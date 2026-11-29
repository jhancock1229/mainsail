import { demo } from './support'

type StoreHolder = { __vue__: { $store: { state: { printer: Record<string, unknown> } } } }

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

/** The element must sit above the bottom bar, not behind it. Visibility alone does not catch that. */
const aboveTheDock = (selector: string) =>
    cy.get('.helm-bar__dock').then(($dock) => {
        const dockTop = $dock[0].getBoundingClientRect().top
        // A hidden element has a zero-size rect, which would pass the position check on its own.
        cy.get(selector)
            .should('be.visible')
            .should(($el) => {
                expect($el[0].getBoundingClientRect().bottom, `${selector} above the dock`).to.be.at.most(dockTop + 1)
            })
    })

const column = (index: number) => cy.get('.sh-columns > *').eq(index)

describe('Helm on narrow screens', () => {
    it('gives every section tab a name and shows only the column the tab picks', () => {
        cy.viewport(390, 844)
        openHelm('/tune/move')

        cy.get('.helm-sections__tab').should('have.length.at.least', 2)
        cy.get('.helm-sections__tab').each(($tab) => {
            expect($tab.text().trim(), 'tab name').to.not.equal('')
        })

        column(0).should('not.have.attr', 'data-helm-hidden')
        column(1).should('have.attr', 'data-helm-hidden')

        cy.get('.helm-sections__tab').eq(1).click()

        column(1).should('not.have.attr', 'data-helm-hidden')
        column(0).should('have.attr', 'data-helm-hidden')
        noSidewaysScroll()
    })

    it('reaches every destination from the bottom bar', () => {
        cy.viewport(390, 844)
        openHelm('/')

        cy.get('.helm-bar__dock .helm-bar__link').should('have.length', 5)
        const destinations: [string, RegExp][] = [
            ['print', /^\/print/],
            ['tune', /^\/tune/],
            ['fix', /^\/fix/],
            ['machine', /^\/machine/],
            ['home', /^\/$/],
        ]
        destinations.forEach(([page, path]) => {
            cy.get(`.helm-bar__dock [data-page="${page}"]`).click()
            cy.location('pathname').should('match', path)
        })
        cy.get('.helm-bar__stop').should('be.visible')
    })

    it('changes layout when the window grows back to desktop width', () => {
        cy.viewport(390, 844)
        openHelm('/tune/move')

        cy.get('.helm-sections').should('exist')
        cy.viewport(1280, 720)

        cy.get('.helm-sections').should('not.exist')
        cy.get('.sh-columns > [data-helm-hidden]').should('not.exist')
        cy.get('.helm-bar').should('exist')
        noSidewaysScroll()
    })

    it('shows the print screen with four speed modes and Pause above the dock on a 5 in display', () => {
        cy.viewport(800, 480)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('have.attr', 'data-state', 'printing')
        cy.get('.helm-print__percent').should('be.visible')
        cy.get('.helm-print__mode').should('have.length', 4)
        cy.get('[data-action="pause"]').should('be.visible')
        aboveTheDock('[data-action="pause"]')
        noPageScroll()
    })

    it('keeps Pause and Cancel above the dock on a 3.5 in display, on the Progress and Preview tabs', () => {
        cy.viewport(480, 320)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('exist')

        cy.get('.helm-print__tab').eq(0).click()
        aboveTheDock('[data-action="pause"]')
        aboveTheDock('[data-action="cancel"]')

        cy.get('.helm-print__tab').eq(1).click()
        aboveTheDock('[data-action="pause"]')
        aboveTheDock('[data-action="cancel"]')
        noPageScroll()
    })

    it('shows the finished print visibly, even when the Controls tab was open', () => {
        cy.viewport(480, 320)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('exist')
        cy.get('.helm-print__tab').eq(2).click()
        demo('finish')

        cy.get('.helm-print', { timeout: 15000 }).should('have.attr', 'data-state', 'finished')
        cy.get('.helm-print__done').should('be.visible').and('contain', 'Print finished')
        cy.get('.helm-print__button').contains('Print it again').should('be.visible')
    })

    it('shows exactly the toggles the printer has, judged from its object names', () => {
        cy.viewport(800, 480)
        openHelm('/', ['quickprint'])

        cy.get('.helm-print', { timeout: 20000 }).should('exist')
        cy.get('#app').then(($app) => {
            const printer = ($app[0] as unknown as StoreHolder).__vue__.$store.state.printer
            const names = Object.keys(printer)
            const power = /enable|psu|power|relay|motor|stepper|heater|pump|supply|ssr/i
            const expected = [
                names.some(
                    (name) =>
                        /^output_pin /.test(name) &&
                        !power.test(name) &&
                        /light|lamp|(^|[_\- ])leds?($|[_\- ])/i.test(name)
                )
                    ? 'light'
                    : null,
                names.includes('fan') ? 'partFan' : null,
                names.some((name) => /^fan_generic /.test(name) && /chamber|exhaust|filter/i.test(name))
                    ? 'chamberFan'
                    : null,
            ].filter((id): id is string => id !== null)

            cy.get('.helm-print__toggle').should(($toggles) => {
                expect([...$toggles].map((toggle) => (toggle as HTMLElement).dataset.toggle)).to.deep.equal(expected)
            })
        })
    })
})
