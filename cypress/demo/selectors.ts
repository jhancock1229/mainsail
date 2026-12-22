// Every Vuetify-owned class the demo specs use lives here: specs must not contain raw `.v-*` or `theme--*` strings.
export const sel = {
    application: '.v-application',
    appBar: '.v-app-bar',
    appBarNavIcon: '.v-app-bar-nav-icon',
    main: '.v-main',
    row: '.v-row',
    navigationDrawer: '.v-navigation-drawer',

    // no leading dot: used with `have.class`
    themeDark: 'v-theme--dark',
    themeLight: 'v-theme--light',
    // Mainsail's own mode class on <html>
    htmlThemeDark: 'theme--dark',
    htmlThemeLight: 'theme--light',

    // These name the content element of an overlay. `activeMenu` matches open menus only (selects and autocompletes
    // too); `menuContent` also matches a menu that is still closing.
    activeDialog: '.v-dialog.v-overlay--active > .v-overlay__content',
    activeOverlay: '.v-overlay--active',
    activeMenu: '.v-menu.v-overlay--active > .v-overlay__content',
    activeTooltip: '.v-tooltip.v-overlay--active > .v-overlay__content',
    menuContent: '.v-menu > .v-overlay__content',
    tooltipContent: '.v-tooltip',
    toast: '.v-toast',
    toastItem: '.v-toast__item',
    alert: '.v-alert',

    tab: '.v-tab',
    activeTab: '.v-tab--selected',
    activeWindowItem: '.v-window-item--active',
    listItem: '.v-list-item',
    dataTable: '.v-data-table',
    itemGroup: '.v-item-group',
    card: '.v-card',
    chip: '.v-chip',
    icon: '.v-icon',

    btn: '.v-btn',
    iconBtn: '.v-btn--icon',
    activeBtn: '.v-btn--active',
    btnToggle: '.v-btn-toggle',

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
