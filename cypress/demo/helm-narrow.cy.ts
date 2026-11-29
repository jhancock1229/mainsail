import { demo } from './support'

const openHelm = (path = '/', seed: string[] = []) => {
    demo('reset')
    demo('helm')
    seed.forEach((command) => demo(command))
    cy.visit(path)
    cy.get('.helm-bar', { timeout: 15000 })
}

const noSidewaysScroll = () =>
    cy.window().should((win) => {
        expect(win.document.documentElement.scrollWidth, 'document width').to.be.at.most(win.innerWidth)
    })

const noPageScroll = () =>
    cy.window().should((win) => {
        expect(win.document.documentElement.scrollHeight, 'document height').to.be.at.most(win.innerHeight)
    })

describe('Helm on narrow screens', () => {
    it('shows section tabs with names on a phone and lets a tab pick the column', () => {
        cy.viewport(390, 844)
        openHelm('/tune/move')

        cy.get('.helm-sections__tab').should('have.length.at.least', 2)
        cy.get('.helm-sections__tab').each(($tab) => {
            expect($tab.text().trim(), 'tab name').to.not.equal('')
        })

        cy.get('.helm-sections__tab').eq(1).click()
        cy.get('.helm-sections__tab').eq(1).should('have.attr', 'aria-selected', 'true')
        cy.get('.sh-columns > [data-helm-hidden]').should('have.length.at.least', 1)
        noSidewaysScroll()
    })

    it('keeps the bottom bar as the way between pages, with every destination reachable', () => {
        cy.viewport(390, 844)
        openHelm('/')

        cy.get('.helm-bar__dock .helm-bar__link').should('have.length', 5)
        cy.get('.helm-bar__dock [data-page="tune"]').click()
        cy.location('pathname').should('match', /^\/tune/)
        cy.get('.helm-bar__stop').should('be.visible')
    })

    it('shows the print screen on a 5 in display while printing, with Pause on the first tab', () => {
        cy.viewport(800, 480)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('have.attr', 'data-state', 'printing')
        cy.get('.helm-print__percent').should('be.visible')
        cy.get('.helm-print__mode').should('have.length', 4)
        cy.get('[data-action="pause"]').should('be.visible')
        noPageScroll()
    })

    it('keeps Pause and Cancel on screen on a 3.5 in display, on the Progress and Preview tabs', () => {
        cy.viewport(480, 320)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('exist')
        cy.get('.helm-print__tab').eq(0).click()
        cy.get('[data-action="pause"]').should('be.visible')
        cy.get('[data-action="cancel"]').should('be.visible')

        cy.get('.helm-print__tab').eq(1).click()
        cy.get('[data-action="pause"]').should('be.visible')
        cy.get('[data-action="cancel"]').should('be.visible')
        noPageScroll()
    })

    it('shows the finished print with its action, whichever tab was open', () => {
        cy.viewport(480, 320)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('exist')
        cy.get('.helm-print__tab').eq(2).click()
        demo('finish')

        cy.get('.helm-print', { timeout: 15000 }).should('have.attr', 'data-state', 'finished')
        cy.get('.helm-print__done').should('contain', 'Print finished')
        cy.get('.helm-print__button').should('contain', 'Print it again')
    })

    it('never offers a toggle the printer does not have', () => {
        cy.viewport(800, 480)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('exist')
        cy.get('.helm-print__toggle').then(($toggles) => {
            const names = [...$toggles].map((toggle) => toggle.dataset.toggle)
            expect(names.every((name) => ['light', 'partFan', 'chamberFan'].includes(name ?? ''))).to.equal(true)
        })
    })

    it('shows the normal interface again when the window grows back to desktop width', () => {
        cy.viewport(1280, 720)
        openHelm('/')

        cy.get('.helm-bar').should('exist')
        cy.get('.helm-sections').should('not.exist')
        cy.get('.helm-print').should('not.exist')
        noSidewaysScroll()
    })
})
