// Every Vuetify-owned class the demo specs depend on lives here, so that the Vuetify 2 to 3 migration
// only has to change this file. Specs must not contain raw `.v-*`, `menuable__*` or `theme--*` strings.
// Mainsail-owned classes and `data-*` attributes stay in the specs.
export const sel = {
    // application root and layout
    application: '.v-application',
    appBar: '.v-app-bar',
    appBarNavIcon: '.v-app-bar__nav-icon',
    main: '.v-main',
    navigationDrawer: '.v-navigation-drawer',

    // theme class names (no leading dot: they are used with `have.class`)
    themeDark: 'theme--dark',
    themeLight: 'theme--light',

    // overlays
    activeDialog: '.v-dialog--active',
    activeOverlay: '.v-overlay--active',
    activeMenu: '.menuable__content__active',
    menuContent: '.v-menu__content',
    tooltipContent: '.v-tooltip__content',
    toast: '.v-toast',
    toastItem: '.v-toast__item',
    alert: '.v-alert',

    // tabs and lists
    tab: '.v-tab',
    activeTab: '.v-tab--active',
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
    switchInput: '.v-input--switch',
    checkboxInput: '.v-input--checkbox',
    selectionRipple: '.v-input--selection-controls__ripple',
    selectSlot: '.v-select__slot',
    label: '.v-label',
    slider: '.v-slider',
    sliderThumbContainer: '.v-slider__thumb-container',
    colorPickerInput: '.v-color-picker__input',
} as const
