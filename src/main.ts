import { createApp } from 'vue'
// First: it brings Vuetify's base styles, which must come before any component's own. Components are imported where
// they're used, each with its stylesheet, and base rules like [type=button]{color:inherit} tie with component rules.
import vuetify from './plugins/vuetify'
import App from './App.vue'
// import './registerServiceWorker'
import router from './router'

import pinia, { createBootStores } from './plugins/pinia'
import { i18n } from './utils/locales'

// REGISTER PLUGINS
// Registration order matters: modules register into shared plugin registries
// (e.g. meetingSettingsPlugins, agendaMenuPlugins) via side effects at import time.
// - auth and organisations must come before meetings (meetings depends on them)
// - sub-modules (polls/methods, speakerLists/genderTags, meetings/dialects) must
//   come after their parent module
import './modules/auth'
import './modules/organisations'
import './modules/meetings'
import './modules/meetings/dialects'
import './modules/active'
import './modules/agendas'
import './modules/discussions'
import './modules/plenary'
import './modules/polls'
import './modules/polls/methods'
import './modules/proposals'
import './modules/reactions'
import './modules/printing'
import './modules/speakerLists'
import './modules/speakerLists/genderTags'
import './modules/rooms'
import './modules/notes'
import './modules/tokenAPI'
import './modules/exportImport/index.js'

import { startAppLoad } from './loader'
import { startTagColors } from './modules/meetings/tagColors'

const app = createApp(App).use(i18n).use(pinia).use(vuetify)

// Stores listening to content types, so they're in place for the first message
createBootStores()

// Start the boot fetches now that pinia is installed. The guards await them,
// so nothing is loaded or mounted until they're through.
startAppLoad()
// Colours #tags in all rendered HTML, wherever it's shown
startTagColors()

app.use(router).mount('#app')
