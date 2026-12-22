import { demo } from './support'
import { sel } from './selectors'

// /demo/xss stores payloads in the newest history job and an announcement; each sets window.__xss when it runs. The
// texts must show, but no payload may run or reach the DOM.

type XssWindow = Cypress.AUTWindow & { __xss?: string }

const payloadsDidNotRun = () => {
    // an <img onerror> only fires once the image fails to load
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

        const slicerCell = () => newestJob().contains('td', 'DemoSlicer')
        slicerCell().should('contain', `<img src=x onerror="window.__xss='slicer'">DemoSlicer`)
        expectNoActiveContent(slicerCell())

        // the note shows in the tooltip of its icon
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

        description()
            .find('a[href="https://docs.mainsail.xyz/"]')
            .should('have.attr', 'target', '_blank')
            .and('have.attr', 'rel', 'noopener noreferrer')

        // the javascript: URL of the title is dropped
        cy.contains(sel.activeMenu, 'XSS announcement').closest('a').should('not.exist')

        payloadsDidNotRun()
    })
})
