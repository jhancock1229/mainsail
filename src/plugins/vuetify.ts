import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'
import { Ripple, Touch } from 'vuetify/directives'

// B1 shape (plan 3.6 / 4.6): keep the Vuetify 2 breakpoints and the 768px mobile breakpoint.
export default createVuetify({
    directives: { Ripple, Touch },
    theme: {
        defaultTheme: 'dark',
        variations: { colors: ['primary', 'secondary'], lighten: 2, darken: 2 },
    },
    icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
    display: {
        mobileBreakpoint: 768,
        thresholds: { xs: 0, sm: 600, md: 960, lg: 1264, xl: 1904, xxl: 2560 },
    },
})
