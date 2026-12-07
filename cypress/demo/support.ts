import { sel } from './selectors'
// Chrome reports this harmless layout notice as an error
Cypress.on('uncaught:exception', (error) => !error.message.includes('ResizeObserver loop'))

const demoRequest = (command: string) => cy.request(`${Cypress.env('demoUrl')}/${command}`)

export const demo = (command: string) => {
    const request = demoRequest(command)

    return command === 'reset' ? demoRequest('classic') : request
}

// Stubbed after the page has loaded: a page served by the service worker does not run Cypress' before-load hooks.
// The app looks at the screen again on every resize.
export const useTouchScreen = () => {
    cy.window().then((win) => {
        Object.defineProperty(win.navigator, 'maxTouchPoints', { value: 5, configurable: true })
        win.dispatchEvent(new Event('resize'))
    })
}

// Vuetify 3 removes a menu's content when its leave transition ends. A key typed or a click made while it runs goes to
// the focused element inside it, which can be removed between two key events (Cypress types Ctrl and K 10 ms apart),
// and the rest of the keys never reach the window. Wait for every menu to be gone (or hidden, for an eager one) before
// the next step. noneVisible does the same for other overlays, by their content class.
export const noneVisible = (selector: string) =>
    cy
        .get('body')
        .should(($body) => expect($body.find(selector).filter(':visible').length, `visible ${selector}`).to.equal(0))
export const menusClosed = () => noneVisible(sel.menuContent)

export const openShell = (path = '/', seed: string[] = []) => {
    demoRequest('reset')
    seed.forEach((command) => demoRequest(command))
    cy.visit(path)
    cy.get('.shell .shell-rail', { timeout: 15000 })
}

export const columnPanels = (column: number, check: (titles: string[]) => void) =>
    cy
        .get(`${sel.main} ${sel.row}`)
        .first()
        .children()
        .eq(column - 1)
        .find('.panel .panel-toolbar .subheading')
        .should(($titles) => check($titles.toArray().map((title) => title.innerText.trim())))

export const openDashboard = () => {
    demo('reset')
    cy.visit('/')
    cy.contains('.panel-toolbar', 'Standby', { timeout: 15000 })
}

export const openDashboardSettings = () => {
    cy.get(`${sel.appBar} button`).eq(-2).click()
    cy.contains(`${sel.activeDialog} ${sel.tab}, ${sel.activeDialog} ${sel.listItem}`, /^\s*Dashboard\s*$/i).click()
}
