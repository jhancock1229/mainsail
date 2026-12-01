import { openDashboard, openDashboardSettings } from './support'
import { sel } from './selectors'

const openUiSettings = () => {
    openDashboardSettings()
    cy.contains(`${sel.activeDialog} ${sel.tab}, ${sel.activeDialog} ${sel.listItem}`, /^\s*UI-Settings\s*$/i).click()
}

describe('Light and dark mode toggle', () => {
    beforeEach(() => {
        openDashboard()
    })

    it('switches between dark and light with one click in the top bar', () => {
        cy.get(sel.application).should('have.class', sel.themeDark)

        cy.get('.mode-toggle-button').click()
        cy.get(sel.application).should('have.class', sel.themeLight)
        cy.get('html').should('have.class', sel.htmlThemeLight)

        cy.get('.mode-toggle-button').click()
        cy.get(sel.application).should('have.class', sel.themeDark)
    })

    it('remembers the chosen mode after a reload', () => {
        cy.get('.mode-toggle-button').click()
        cy.get(sel.application).should('have.class', sel.themeLight)

        cy.reload()
        cy.contains('.panel-toolbar', 'Standby', { timeout: 15000 })
        cy.get(sel.application).should('have.class', sel.themeLight)
    })

    it('says what a click will do', () => {
        cy.get('.mode-toggle-button').should('have.attr', 'aria-label', 'Switch to light mode')
        cy.get('.mode-toggle-button').click()
        cy.get('.mode-toggle-button').should('have.attr', 'aria-label', 'Switch to dark mode')
    })

    it('offers an auto mode that follows the system', () => {
        openUiSettings()
        cy.contains(`${sel.activeDialog} ${sel.input}`, 'Dark').click()
        cy.contains(`${sel.menuContent} ${sel.listItem}`, 'Auto (follow system)').click()

        cy.window().then((win) => {
            const systemDark = win.matchMedia('(prefers-color-scheme: dark)').matches
            cy.get(sel.application).should('have.class', systemDark ? sel.themeDark : sel.themeLight)
        })
    })

    it('can be removed from the top bar in the settings', () => {
        openUiSettings()
        cy.contains(sel.activeDialog, 'Light/dark toggle in the top bar')
        cy.get(sel.activeDialog)
            .invoke('text')
            .should('not.match', /Settings\.UiSettingsTab\./i)
        cy.get(`${sel.activeDialog} .show-mode-toggle-switch`).click()

        cy.get('.mode-toggle-button').should('not.exist')
    })
})
