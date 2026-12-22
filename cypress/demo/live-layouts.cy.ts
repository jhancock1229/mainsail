import { columnPanels, demo, openDashboard, openDashboardSettings, openShell } from './support'
import { sel } from './selectors'

// as in src/store/gui/layoutPoll.ts
const LAYOUT_POLL_INTERVAL = 3000
const SYNCED = { timeout: 15000 }

const store = (key: string, value: unknown) =>
    demo(`dbset?key=${key}&value=${encodeURIComponent(JSON.stringify(value))}`)

// Every poll ends by timing the next one. The first may have read before the change, the next two have not.
const waitForPolls = () =>
    cy.window().then((win) => {
        const timers = Cypress.sinon.spy(win, 'setTimeout')
        cy.wrap(timers, SYNCED).should(() => {
            const polls = timers.withArgs(Cypress.sinon.match.func, LAYOUT_POLL_INTERVAL)
            expect(polls.callCount).to.be.at.least(3)
        })
    })

// a reload would remove the mark
const markPage = () => cy.get('body').invoke('attr', 'data-same-page', 'yes')
const samePage = () => cy.get('body').should('have.attr', 'data-same-page', 'yes')

describe('Layout changes from another window', () => {
    it('shows another Home layout without a reload, but not while the editor is open', () => {
        openShell('/', ['home-layouts/named'])
        cy.get('.shell-home-menu').should('contain', 'Everyday')
        markPage()

        store('shellHome.active', 'workshop')
        cy.contains('.shell-home-menu', 'Workshop', SYNCED)
        cy.get('.shell-home [data-column="1"] [data-block="ready"]')

        cy.get('.shell-home-menu').click()
        cy.get(`${sel.activeMenu} .shell-home-menu__edit`).click()
        cy.get('.shell-home-editor__title').should('contain', 'Workshop')
        store('shellHome.active', 'glance')
        waitForPolls()
        cy.get('.shell-home-editor__title').should('contain', 'Workshop')

        cy.get('.shell-home-editor__done').click()
        cy.contains('.shell-home-menu', 'At a glance', SYNCED)
        samePage()
    })

    it('shows changed dashboard panels, but not while the dashboard is edited', () => {
        const temperatures = () => cy.get('.dashboard-slot[data-panel="temperature"]', SYNCED)
        const showTemperatures = (visible: boolean) =>
            store('dashboard.desktopLayout2', [
                { name: 'temperature', visible },
                { name: 'miniconsole', visible: true },
            ])

        openDashboard()
        markPage()

        showTemperatures(false)
        temperatures().should('not.exist')

        cy.get('.dashboard-layout-bar__edit').click()
        showTemperatures(true)
        waitForPolls()
        temperatures().should('have.class', 'dashboard-slot--hidden')

        cy.get('.dashboard-layout-editor__done').click()
        temperatures().should('not.have.class', 'dashboard-slot--hidden')
        columnPanels(2, (titles) => expect(titles).to.deep.equal(['Temperatures', 'Console']))
        samePage()
    })

    it('goes on after the layout settings were closed', () => {
        openDashboard()
        openDashboardSettings()
        cy.get(`${sel.activeDialog} .layout-list`)
        cy.get('.settings-menu-dialog .panel-toolbar button').last().click()
        cy.get(sel.activeDialog).should('not.exist')

        demo('layouts/named')
        cy.contains('.dashboard-layout-bar__switcher', 'Everyday', SYNCED)
    })

    it('works in touch mode without a PIN prompt and keeps the hidden panels hidden', () => {
        const tabs = (check: (names: (string | undefined)[]) => void) =>
            cy
                .get('.kiosk-dashboard__tab', SYNCED)
                .should(($tabs) => check($tabs.toArray().map((tab) => tab.dataset.panel)))

        const showToolhead = (visible: boolean) =>
            store('dashboard.desktopLayout1', [
                { name: 'webcam', visible: true },
                { name: 'toolhead-control', visible },
            ])

        demo('reset')
        showToolhead(false)
        store('kiosk.hiddenPanels', ['webcam'])
        store('kiosk.pin', { salt: 'a1', hash: 'b2', iterations: 1 })
        ;['cancelPrint', 'restart', 'deleteFile', 'configEdit'].forEach((action) =>
            store(`kiosk.actions.${action}`, 'pin')
        )
        cy.visit('/?kiosk=1')
        tabs((names) => expect(names).to.include('temperature').and.not.include('toolhead-control'))
        markPage()

        showToolhead(true)
        tabs((names) => expect(names).to.include('toolhead-control').and.not.include('webcam'))
        cy.get('.kiosk-pin-dialog').should('not.exist')
        samePage()
    })
})
