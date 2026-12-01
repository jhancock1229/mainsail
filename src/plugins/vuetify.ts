import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'
import { Ripple, Touch } from 'vuetify/directives'

// Keeps the Vuetify 2 breakpoints and the 768px mobile breakpoint (plan 4.6).
// Theme variations generate the `--v-theme-<color>-lighten-N` / `-darken-N` variables (plan 4.3).
export default createVuetify({
    directives: { Ripple, Touch },
    theme: {
        defaultTheme: 'dark',
        variations: { colors: ['primary', 'secondary'], lighten: 4, darken: 4 },
    },
    icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
    display: {
        mobileBreakpoint: 768,
        thresholds: { xs: 0, sm: 600, md: 960, lg: 1264, xl: 1904, xxl: 2560 },
    },
})
