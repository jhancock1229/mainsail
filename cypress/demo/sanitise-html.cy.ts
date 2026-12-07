import { demo } from './support'
import { sel } from './selectors'

// /demo/xss stores XSS payloads in the newest history job (note and slicer metadata) and in an announcement. Each
// payload sets window.__xss when it runs. The texts must still show, the payloads must not run or reach the DOM.

type XssWindow = Cypress.AUTWindow & { __xss?: string }

const payloadsDidNotRun = () => {
    // an <img onerror> fires once the image fails to load: give it the time to do so
    cy.wait(1000)
    cy.window().should((win) => expect((win as XssWindow).__xss, 'a payload ran').to.equal(undefined))
}

const expectNoActiveContent = (subject: Cypress.Chainable<JQuery<HTMLElement>>) =>
    subject.should(($el) => {
        expect($el.find('img, script, svg[onload], [onerror], [onload]'), 'active content').to.have.length(0)
        expect($el.find('a[href^="javascript"], a[href^="data:"]'), 'javascript: and data: links').to.have.length(0)
    })

const newestJob = () => cy.contains('.history-list-panel tr', 'phone_stand.gcode', { timeout: 15000 })

describe('Server-provided HTML is sanitised', () => {
    beforeEach(() => {
        demo('reset')
        demo('xss')
    })

    it('shows a history note and the slicer metadata as text without running their payloads', () => {
        cy.visit('/history')
        newestJob().should('exist')

        // the slicer cell shows the metadata as text, markup included
        const slicerCell = () => newestJob().contains('td', 'DemoSlicer')
        slicerCell().should('contain', `<img src=x onerror="window.__xss='slicer'">DemoSlicer`)
        expectNoActiveContent(slicerCell())

        // the note is plain text from a textarea: it shows in the tooltip of its icon as typed, markup included, with
        // its line break and a link for the URL
        newestJob().find('td.text-right').find(sel.icon).first().trigger('mouseenter')
        cy.get(sel.activeTooltip)
            .should('contain', 'Job note <b>bold</b>')
            .and('contain', `<img src=x onerror="window.__xss='img'">`)
            .and('contain', 'see https://docs.mainsail.xyz/')
        cy.get(sel.activeTooltip).find('b').should('not.exist')
        cy.get(sel.activeTooltip).find('br').should('exist')
        cy.get(sel.activeTooltip)
            .find('a[href="https://docs.mainsail.xyz/"]')
            .should('have.attr', 'rel', 'noopener noreferrer')
        expectNoActiveContent(cy.get(sel.activeTooltip))

        payloadsDidNotRun()
    })

    it('shows an announcement as text with clickable links without running its payloads', () => {
        cy.visit('/')
        cy.contains('.panel-toolbar', 'Standby', { timeout: 15000 })

        cy.get('.notification-menu__button').first().click()
        cy.contains(sel.activeMenu, 'XSS announcement').should('be.visible')

        const description = () =>
            cy.contains('.notification-menu-entry__description', 'Announcement', { matchCase: true })
        description().should('contain', 'javascript link').find('b').should('have.text', 'bold')
        expectNoActiveContent(description())

        // a bare URL in the text becomes a link that opens in a new tab without access to Mainsail
        description()
            .find('a[href="https://docs.mainsail.xyz/"]')
            .should('have.attr', 'target', '_blank')
            .and('have.attr', 'rel', 'noopener noreferrer')

        // the title is not a link: its javascript: URL is dropped
        cy.contains(sel.activeMenu, 'XSS announcement').closest('a').should('not.exist')

        payloadsDidNotRun()
    })

    it('shows a G-code response without its styles, forms, images or command links', () => {
        cy.visit('/console')
        const entry = () => cy.contains('.console-message', 'XSS console', { timeout: 15000 })

        entry().should('contain', 'cover').and('contain', 'FIRMWARE_RESTART')
        entry().should(($entry) => {
            expect($entry.find('[style], form, input, img, a.command, [class~="command"]')).to.have.length(0)
        })
        // the injected link is no command: clicking it puts nothing into the input
        entry().contains('a', 'FIRMWARE_RESTART').click()
        cy.get(`${sel.main} textarea, ${sel.main} input[type="text"]`).each(($field) => {
            expect(($field[0] as HTMLInputElement).value).not.to.contain('FIRMWARE_RESTART')
        })

        payloadsDidNotRun()
    })
})
