import { openDashboard, openShell } from './support'
import { sel } from './selectors'

// Screenshots only: records how every page, settings tab and main dialog looks. CI uploads them as an artifact.
const mod = Cypress.platform === 'darwin' ? '{meta}' : '{ctrl}'
const viewports = [
    { name: 'wide', width: 1500, height: 1100 },
    { name: 'narrow', width: 600, height: 900 },
]
const pages = ['home', 'print', 'tune', 'fix', 'machine', 'settings']
const settleMs = 500

const shot = (viewport: string, name: string) => {
    cy.wait(settleMs)
    cy.screenshot(`${viewport}/${name}`, { capture: 'viewport', overwrite: true })
}

// Below SHELL_MIN_WIDTH (src/plugins/shellNavigation.ts) the section bar replaces the page tabs, and the settings tab
// list only shows on the first section.
const compactWidth = 960

// Read at once, so a loop can click the elements one by one. Empty when nothing is visible, so a missing tab bar is
// skipped.
const visibleValues = (selector: string, attribute: string) =>
    cy.get('body').then(($body) =>
        $body
            .find(selector)
            .filter(':visible')
            .toArray()
            .map((element) => element.getAttribute(attribute) ?? '')
    )

const openRailPage = (page: string) => {
    cy.get(`.shell-rail [data-page="${page}"]`).scrollIntoView().click({ force: true })
    cy.get('.shell__main .sh-page', { timeout: 10000 })
}

// forced: in the narrow layout the arrow of the tab bar can cover the Dashboard tab
const openDashboardSettings = () => {
    cy.get(`${sel.appBar} button`).eq(-2).click()
    cy.contains(`${sel.activeDialog} ${sel.tab}, ${sel.activeDialog} ${sel.listItem}`, /^\s*Dashboard\s*$/i).click({
        force: true,
    })
}

const closeSettingsDialog = () => {
    cy.get('.settings-menu-dialog .panel-toolbar button').last().click({ force: true })
    cy.get(sel.activeDialog).should('not.exist')
    // the scrim of a closing dialog still covers the page for a moment
    cy.get(sel.activeOverlay).should('not.exist')
}

viewports.forEach(({ name, width, height }) => {
    describe(`Visual baseline ${name} (${width}x${height})`, () => {
        beforeEach(() => {
            cy.viewport(width, height)
        })

        it('shell: every page and its tabs', () => {
            openShell()
            pages.forEach((page) => {
                openRailPage(page)
                shot(name, `shell-${page}`)

                // no page tabs; settings has its own test below
                if (page === 'home' || page === 'settings') return

                // wide: the page tabs; compact: the section bar
                const bars = [
                    { selector: '.sh-page__tabs [data-tab]', attribute: 'data-tab' },
                    { selector: '.shell-sections [data-entry]', attribute: 'data-entry' },
                ]
                bars.forEach(({ selector, attribute }) => {
                    visibleValues(selector, attribute).then((values) => {
                        values.forEach((value, index) => {
                            // the bar can change while it is used, so a missing entry is skipped
                            cy.get('body').then(($body) => {
                                const $entry = $body.find(selector).filter(`[${attribute}="${value}"]:visible`)
                                if ($entry.length === 0) return

                                cy.wrap($entry.first()).scrollIntoView().click({ force: true })
                                shot(name, `shell-${page}-${attribute === 'data-tab' ? value : `section-${index + 1}`}`)
                            })
                        })
                    })
                })
            })
        })

        it('shell: every settings tab', () => {
            openShell()
            openRailPage('settings')
            cy.get('.shell-settings__tabs').should('be.visible')
            visibleValues('.shell-settings__tabs [data-tab]', 'data-tab').then((tabs) => {
                tabs.forEach((tab, index) => {
                    // compact: opening a tab replaces the tab list
                    if (index > 0 && width < compactWidth) {
                        openRailPage('settings')
                        cy.get('.shell-settings__tabs').should('be.visible')
                    }

                    cy.get(`.shell-settings__tabs [data-tab="${tab}"]`).scrollIntoView().click({ force: true })
                    shot(name, `shell-settings-${tab}`)
                })
            })
        })

        it('shell: command palette', () => {
            openShell()
            cy.get('body').type(`${mod}k`)
            shot(name, 'shell-dialog-command-palette')
        })

        it('classic dashboard', () => {
            openDashboard()
            shot(name, 'classic-dashboard')
        })

        it('classic: every settings dialog tab', () => {
            openDashboard()
            openDashboardSettings()
            shot(name, 'classic-dialog-settings')

            // only the tabs of the dialog, which can be scrolled out of view in the narrow layout
            const tabs = `${sel.activeDialog} ${sel.tab}`
            cy.get(tabs).then(($tabs) => {
                const count = $tabs.length

                for (let index = 0; index < count; index++) {
                    if (index > 0) openDashboardSettings()
                    cy.get(tabs).eq(index).scrollIntoView().click({ force: true })
                    shot(name, `classic-dialog-settings-${index + 1}`)
                    closeSettingsDialog()
                }
            })
        })

        it('classic: command palette', () => {
            openDashboard()
            cy.get('body').type(`${mod}k`)
            shot(name, 'classic-dialog-command-palette')
        })
    })
})
