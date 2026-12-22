import { demo, menusClosed, openDashboard, openDashboardSettings } from './support'
import { sel } from './selectors'

// Errors that only show at run time: each test drives the real component and checks what was sent.

const gcodeLog = (check: (scripts: string[]) => void) =>
    cy.request(`${Cypress.env('demoUrl')}/gcode-log`).then((response) => check(response.body as string[]))
const toolhead = () => cy.contains('.panel', 'Toolhead')

describe('Vue 3 runtime regressions', () => {
    beforeEach(() => openDashboard())

    // undeclared, `submit` would also bind to the root <form> and send the SubmitEvent
    it('sends a number input once on Enter, with its name and value', () => {
        cy.get('.machine-settings-panel input').first().clear().type('321{enter}')
        cy.wait(1500)
        gcodeLog((scripts) => expect(scripts).to.deep.equal(['SET_VELOCITY_LIMIT VELOCITY=321']))
    })

    it('sends a move-to position once on Enter', () => {
        toolhead().contains('button', /all/i).click()
        toolhead().find('input[type=number]').first().should('not.be.disabled').clear().type('12{enter}')
        cy.wait(1000)
        gcodeLog((scripts) => expect(scripts.filter((script) => script.includes('G1 X12'))).to.have.length(1))
    })

    // structuredClone() throws a DataCloneError on a reactive preset
    it('edits a temperature preset', () => {
        openDashboardSettings()
        cy.contains(`${sel.activeDialog} ${sel.tab}, ${sel.activeDialog} ${sel.listItem}`, /presets/i).click()
        cy.contains(`${sel.activeDialog} button`, /^\s*edit\s*$/i).click()
        cy.get(`${sel.activeDialog} form input`).first().should('have.value', 'ABS').clear().type('ABS+')
        cy.contains(`${sel.activeDialog} button`, /update preset/i).click()
        cy.contains(sel.activeDialog, 'ABS+').should('contain', 'Extruder: 250°C')
    })

    // Vuetify emits `end` only for a pointer drag
    it('sends a slider change made with the keyboard once', () => {
        // keys typed while a menu closes go to the element focused inside it
        menusClosed()
        toolhead()
            .contains(sel.row, /speed factor/i)
            .find(sel.sliderThumbContainer)
            .focus()
            .type('{rightarrow}{rightarrow}{rightarrow}')
        cy.wait(1500)
        gcodeLog((scripts) => expect(scripts).to.deep.equal(['M220 S103']))
    })

    // CodeMirror does not work through a Vue proxy
    it('highlights the syntax of a config file in the editor', () => {
        cy.visit('/config')
        cy.contains(`${sel.main} td`, 'printer.cfg', { timeout: 15000 }).click()
        cy.get('.cm-content', { timeout: 15000 })
            .should('contain', 'kinematics')
            .find('span[class]')
            .should('have.length.greaterThan', 50)
    })

    it('shows the tracking switch of the G-code viewer as an icon', () => {
        demo('print')
        cy.visit('/viewer?filename=demo.gcode')
        cy.contains('button', 'Tracking', { timeout: 20000 }).should('not.contain', 'M17').find('svg').should('exist')
        demo('idle')
    })
})
