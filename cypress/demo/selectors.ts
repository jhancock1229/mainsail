// Every Vuetify-owned class the demo specs depend on lives here (Vuetify 3 values since B1), so that a Vuetify
// change only has to touch this file. Specs must not contain raw `.v-*`, `menuable__*` or `theme--*` strings.
// Mainsail-owned classes and `data-*` attributes stay in the specs.
export const sel = {
    // application root and layout
    application: '.v-application',
    appBar: '.v-app-bar',
    appBarNavIcon: '.v-app-bar-nav-icon',
    main: '.v-main',
    row: '.v-row',
    navigationDrawer: '.v-navigation-drawer',

    // theme class names (no leading dot: they are used with `have.class`)
    themeDark: 'v-theme--dark',
    themeLight: 'v-theme--light',
    // Mainsail's own mode class on <html> (App.vue sets it; shell.css and page.css key on it). It kept the Vuetify 2
    // name, so it lives here to keep raw `theme--*` strings out of the specs
    htmlThemeDark: 'theme--dark',
    htmlThemeLight: 'theme--light',

    // overlays. Vuetify 3 renders an overlay as `.v-overlay.v-dialog|v-menu|v-tooltip` with the content (and the
    // component's content-class) on its `.v-overlay__content` child, so these name that content element. Specs compose
    // `${sel.activeDialog}.command-palette`, which still reads right. `activeMenu` matches open menus only (also the
    // menus of selects and autocompletes), not dialogs or tooltips. `menuContent` matches a menu while it is open or
    // still closing: Vuetify 3 removes it when the leave transition ends (an eager menu stays, hidden).
    activeDialog: '.v-dialog.v-overlay--active > .v-overlay__content',
    activeOverlay: '.v-overlay--active',
    activeMenu: '.v-menu.v-overlay--active > .v-overlay__content',
    activeTooltip: '.v-tooltip.v-overlay--active > .v-overlay__content',
    menuContent: '.v-menu > .v-overlay__content',
    tooltipContent: '.v-tooltip',
    toast: '.v-toast',
    toastItem: '.v-toast__item',
    alert: '.v-alert',

    // tabs and lists
    tab: '.v-tab',
    activeTab: '.v-tab--selected',
    activeWindowItem: '.v-window-item--active',
    listItem: '.v-list-item',
    dataTable: '.v-data-table',
    itemGroup: '.v-item-group',
    card: '.v-card',
    chip: '.v-chip',
    icon: '.v-icon',

    // buttons
    btn: '.v-btn',
    iconBtn: '.v-btn--icon',
    activeBtn: '.v-btn--active',
    btnToggle: '.v-btn-toggle',

    // inputs
    input: '.v-input',
    switchInput: '.v-switch',
    checkboxInput: '.v-checkbox',
    selectionRipple: '.v-selection-control__input',
    selectSlot: '.v-field',
    label: '.v-label',
    slider: '.v-slider',
    sliderThumbContainer: '.v-slider-thumb',
    colorPickerInput: '.v-color-picker-edit__input',
} as const
