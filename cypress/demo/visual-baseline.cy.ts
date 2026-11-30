import { openDashboard, openDashboardSettings, openShell } from './support'
import { sel } from './selectors'

// Screenshots only. This spec asserts nothing about the interface: it records how every page, the settings
// tabs and the main dialogs look before the Vue 3 / Vuetify 3 migration, so that each migration phase can be
// compared against it. CI uploads the cypress screenshots folder as an artifact.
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

// names of the elements matching a selector, read once so that the loops below can click them one by one
const attributeValues = (selector: string, attribute: string, callback: (values: string[]) => void) =>
    cy.get(selector).then(($elements) => {
        callback($elements.toArray().map((element) => element.getAttribute(attribute) ?? ''))
    })

viewports.forEach(({ name, width, height }) => {
    describe(`Visual baseline ${name} (${width}x${height})`, () => {
        beforeEach(() => {
            cy.viewport(width, height)
        })

        it('shell: every page and its tabs', () => {
            openShell()
            pages.forEach((page) => {
                cy.get(`.shell-rail [data-page="${page}"]`).click()
                shot(name, `shell-${page}`)

                if (page === 'settings') return

                attributeValues('.sh-page__tabs [data-tab]', 'data-tab', (tabs) => {
                    tabs.forEach((tab) => {
                        cy.get(`.sh-page__tabs [data-tab="${tab}"]`).click()
                        shot(name, `shell-${page}-${tab}`)
                    })
                })
            })
        })

        it('shell: every settings tab', () => {
            openShell()
            cy.get('.shell-rail [data-page="settings"]').click()
            attributeValues('.shell-settings__tabs [data-tab]', 'data-tab', (tabs) => {
                tabs.forEach((tab) => {
                    cy.get(`.shell-settings__tabs [data-tab="${tab}"]`).click()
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

            const entries = `${sel.activeDialog} ${sel.tab}, ${sel.activeDialog} ${sel.listItem}`
            cy.get(entries).then(($entries) => {
                const count = $entries.length

                // every tab starts from a freshly opened dialog, because the narrow layout replaces the list
                // with the selected tab
                for (let index = 0; index < count; index++) {
                    if (index > 0) openDashboardSettings()
                    cy.get(entries).eq(index).click()
                    shot(name, `classic-dialog-settings-${index + 1}`)
                    cy.get('body').type('{esc}')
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
