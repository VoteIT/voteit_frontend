# Changelog

Document notable changes here.

Version format is `major`.`minor`.`patch`. Until major version 1 is realeased, API changes accours on minor version bumps, but never on patch version bumps.

## Unreleased

- Ranked polls: A proposal can be selected as any position already taken, from a dropdown on the button. The proposals after it move down. Proposals already selected can switch position the same way
- Ranked polls: The proposals in the ballot can be sorted by your ranking, when they're shown in another order
- Ranked polls and approval polls: The text shown when a vote is valid makes it clear that it's not cast until you click Vote
- Bugfix: Ranked polls: The position of each proposal is shown in a vote that can't be changed, without an empty box below the proposal

## 1.10.3 (2026-12-26)

- Sorting: Lists of rooms sort numbers by value ("Room 2" before "Room 10") and follow the language's alphabet
- Poll results: In results with approve, deny and abstain, the winning choice is filled and the others are tinted. The choices no longer look clickable, and wrap on narrow screens
- Bugfix: Repeated IRV can be selected as poll method again, in organisations where it's enabled. Fixes [#462](https://github.com/VoteIT/voteit_frontend/issues/462)
- Bugfix: Speaker history shows an error message if it can't be fetched, instead of loading forever
- Bugfix: Speaker lists can no longer be added, changed or activated when the meeting is closed
- Bugfix: Adding speakers by name is hidden when the speaker system is inactive or the meeting is closed
- Bugfix: Number keys no longer start a speaker when the speaker system is inactive
- Bugfix: Sort order names in the agenda item filter follow the language when it's changed
- Bugfix: Links where a meeting, agenda item, poll or room id isn't a number always show the "page not found" page. Before, such a poll link opened an empty page
- Bugfix: A vote is confirmed as soon as the server has accepted it, also in the voting window, instead of when the update arrives
- Bugfix: The ballot stays open while changing a vote, even if an update of the vote arrives
- Bugfix: Going to another poll right after voting no longer shows it as voted in, when the connection is slow
- Bugfix: The heading for denied proposals in results of older poll methods follows the number of denied proposals
- Bugfix: Taking over the broadcast to start a poll asks for confirmation, if any of the proposals are already in an ongoing poll. It no longer starts a second poll, if the poll was started before someone else took over
- Bugfix: Closing the dialog for starting a poll no longer takes over the broadcast from someone else
- Bugfix: Starting a poll in the plenary view shows if the poll couldn't be broadcasted, with a button for trying again
- Bugfix: The list of polls in the voting window shows if you have voted based on each poll's own electoral register

## 1.10.2 (2026-12-17)

- Minutes and documents: Text body from agenda items can be included again. It's off by default, and fetched when turned on.
- Minutes and documents: A Copy button next to Print copies the document as formatted text, ready to paste into a word processor or email. Older browsers that can't copy formatted text get a message asking to update the browser

## 1.10.1 (2026-12-16)

- Sorting: Alphabetical proposal order in polls sorts numbers by value ("2" before "10") and follows the language's alphabet. [#459](https://github.com/VoteIT/voteit_frontend/issues/459)
- Bugfix: Changes to electoral registers show up right away again.

## 1.10.0 (2026-12-15)

Version 1.9 is skipped, to keep frontend and backend versions in sync.

- Removed users: Anonymised users are shown as "Removed user (id)" in proposals, posts, speaker lists and user lists, with a removed user icon on their avatar. Mentions of removed users show the same label
- Speaker handling: Adding a speaker by name shows users who can't be added as disabled, with the reason (already in queue, speaking or not allowed to speak). Users who may speak only through a speaker role in the room can now be added by name. [#163](https://github.com/VoteIT/voteit_frontend/issues/163)
- Editing proposals: When an edit changes the author, but other content refers to the proposal's id, the dialog says that the proposal keeps its id
- Editing polls: Moderators can edit private and upcoming polls from the poll menu: proposals, title, proposal order, method settings and withheld result. The poll method can't be changed. The proposal selection says how many proposals the method takes. Closes [#171](https://github.com/VoteIT/voteit_frontend/issues/171)
- Starting polls: Approved, denied and voting proposals can be added to a poll, listed in a dropdown below the published ones. Proposals show their state when selecting, and clicking an author name selects the proposal instead of opening its popup. Needs backend 1.10
- Archived meetings: Meetings that are archived, or about to be archived or deleted, no longer offer changes that the server refuses, like editing the meeting, the control panel, invitations, and adding, editing, deleting or changing state of polls. Before, archived meetings weren't recognised as such
- Tags: `#tags` are coloured everywhere, including minutes and documents. Fixes [#160](https://github.com/VoteIT/voteit_frontend/issues/160)
- Deleting meeting groups: The confirmation warns how many proposals and discussion posts will lose the group. When a group can't be deleted, the dialog says why: proposals or posts made as the group, or groups delegating to it. Bulk delete, only offered in upcoming meetings, removes the groups it can, lists the rest and keeps them selected. Permission errors from the server show the server's reason instead of "Forbidden (HTTP 403)". Needs backend 1.10. [#274](https://github.com/VoteIT/voteit_frontend/issues/274)
- Connection: The client no longer reconnects every few seconds forever when the server drops the connection right after connecting. Electoral registers that fail to load are retried with a growing delay instead of on every update. [#116](https://github.com/VoteIT/voteit_frontend/issues/116)
- Electoral registers: An expanded register has a Compare menu listing the meeting's other registers. Picking one shows the voters added, removed and with changed weight, going from the older register to the newer. [#202](https://github.com/VoteIT/voteit_frontend/issues/202)

## 1.8.0 (2026-11-26)

- Removal requests: Users whose only trace is in the log, for instance from meetings that have since been deleted, are shown as such and will be anonymised rather than deleted. Requests show how many log entries the user has made
- Tags are shown as chips, and `#tags` in rich text and in the editor look the same. Tags typed in the editor get their color right away, and the pointer only shows where clicking a tag does something. Disabled tags can no longer be clicked
- Speaker handling shows group memberships (and gender, when used) for the current speaker, like the queue does. Speaker statistics show them under each name. [#364](https://github.com/VoteIT/voteit_frontend/issues/364)
- Meeting control panel warnings show in the meeting menu, on the panel cards and on the advanced settings menu: when the meeting is listed but has no active access policy, or when the dialect requires a component that's turned off. [#366](https://github.com/VoteIT/voteit_frontend/issues/366)
- Vote transfers (main and substitute): Lists of members and transfer targets are in alphabetical order, with a search field when there are more than 5. Transfers that involve you are shown first, and returning a vote is in the transfer menu. The transfer menu says that a transfer applies to polls started from then on. [#387](https://github.com/VoteIT/voteit_frontend/issues/387)
- Adding proposals: When a proposal has more than one paragraph, a checkbox lets the user post each paragraph as a separate proposal, with a preview of each. Publishing a proposal that starts with approve or reject (e.g. "Bifall", "Avslag") asks for confirmation, since that's done when voting. The dialog is titled "Publish proposal". [#423](https://github.com/VoteIT/voteit_frontend/issues/423)
- Plenary view: Proposals show their other tags (tags not in the text). Clicking one, for example another proposal's id, selects all proposals with that tag. Fixes [#369](https://github.com/VoteIT/voteit_frontend/issues/369)
- Electoral registers: Each register links to the polls that used it. Registers with more than 20 voters hide the voter list until you click "Show voters". [#258](https://github.com/VoteIT/voteit_frontend/issues/258)
- Invitations: Each invitation card shows the roles the invitation gives (other than participant), as icons with the role name on hover. [#282](https://github.com/VoteIT/voteit_frontend/issues/282)
- Agenda items: Moderators can allow or block new proposals with a switch next to the add proposal button, as in the plenary view. [#216](https://github.com/VoteIT/voteit_frontend/issues/216)
- Agenda editing: When some of the selected agenda items have ongoing polls, a warning says they can't be moved out of ongoing, and only states the other items can change to can be picked. [#374](https://github.com/VoteIT/voteit_frontend/issues/374)
- Voting: The "Time to vote" bubble opens by itself when there's a poll you haven't voted in, so it's clear where to vote. All bubbles share the same header style and width. [#280](https://github.com/VoteIT/voteit_frontend/issues/280)
- Tags: While typing a tag, a hint says to press Enter to add it. A tag still typed when you leave the field (for example by clicking post or save) is added instead of lost. Fixes [#146](https://github.com/VoteIT/voteit_frontend/issues/146)
- Polls: When a moderator changes a poll's state, the group for the new state opens, so the poll stays in view instead of disappearing into a collapsed group. Fixes [#214](https://github.com/VoteIT/voteit_frontend/issues/214)
- Meeting group import: The id column is optional. A row without an id updates the group with the same name, or creates a new group. After importing, a message says how many groups were created and updated
- Bugfix: Members of a meeting group can retract proposals posted as that group, like the author can. Retracting requires the proposer role, as on the server. Fixes [#254](https://github.com/VoteIT/voteit_frontend/issues/254)
- Bugfix: Flag buttons that can't be toggled keep their color instead of looking disabled. Fixes [#415](https://github.com/VoteIT/voteit_frontend/issues/415)
- New partial to pick login account among duplicates, or merge
- Home and join pages show invitations that were accepted by another account. Accounts tied to the same login can be switched to from there, other accounts are listed with a hint

## 1.7.5 (2026-11-23)

- Plenary view: The polls menu can start voting methods that aren't quick start options, with the selected proposals and the regular poll form. [#370](https://github.com/VoteIT/voteit_frontend/issues/370)

## 1.7.4 (2026-11-20)

- Bugfix: The select-all checkbox in the agenda, invitation and meeting group tables selects the rows on the current page, but deselecting now clears the whole selection. Before, rows on other pages stayed selected and were included in bulk actions
- Bugfix: Meeting import and clone no longer show duplicate warnings while the import is running. The imported content reached the meeting before the import finished, so it was flagged as colliding with itself

## 1.7.3 (2026-11-19)

- Bugfix: Meeting import no longer fails when the file leaves out optional sections or fields, such as reaction buttons or the meeting title

## 1.7.2 (2026-11-19)

- Docker image is based on nginx-unprivileged and runs as a non-root user. It listens on port 8080 instead of 80, so deployments must point to the new port

## 1.7.1 (2026-11-19)

- Base image updates

## 1.7.0 (2026-11-17)

- Account removal: users can ask to be forgotten from a "Forget me" card on the profile page. While a request is pending they're sent to a page where they can abort it
- Removal requests control panel: organisation managers see who has asked to be removed, what each user is connected to, and when they can be removed. Removing asks for the userid to be typed and says whether the user was deleted or anonymised. Requests can be postponed, with a warning when removing a user anyway
- Organisation contact info includes a data protection contact
- Closing a meeting with published or voting proposals asks the moderator to confirm, like closing an agenda item does
- Failed votes show a translated message that depends on what went wrong, and offer to try again on timeouts, lost connection or server errors, instead of an untranslated "Critical error" alert
- Confirmation dialogs wait for the confirm action to finish before closing
- Polyfills for newer JS APIs come from the Vite legacy plugin, targeting the supported browsers (Chrome/Edge 88, Firefox 78, Safari 14.1), replacing core-js
- Speaker list meeting bubble: shows the active speaker list with its queue and a button to enter or leave it. When several rooms have active lists, the user picks which one to follow, and the choice is remembered per meeting
- Text documents: paragraphs with change proposals have a "Show proposals" button, opening a dialog with the paragraph and its proposals. Arrow keys or Previous/Next buttons step between paragraphs with proposals
- Text document form uses Vuetify fields with validation

## 1.6.0 (2026-11-09)

- Participant lists handle user emails being left out, which the server now only sends to moderators and organisation managers. Participant search matches on email only when it is available

## 1.5.2 (2026-11-02)

- Poll cards: improved layout and result display
- Dates and times are formatted using the selected language
- Speaker list controls: removed the deprecated option to add speakers by participant number
- Bugfix: the first agenda state with items was no longer opened automatically when loading a meeting
- Dependencies: Pinia upgraded to 4.1, luxon removed in favour of native browser date functions, and package updates from audit

## 1.5.1 (2026-10-27)

- Danish translation, and translation fixes for English and Swedish
- Translations fetched from the server are reloaded when the language changes
- Loading screen shows animated bokeh dots

## 1.5.0 (2026-10-19)

- Server notices (`s.msg`) are shown in a dialog with a Close button, with a large colored icon for info, warning or error
- Join page: invitations to the meeting are shown on the join page and replace the access policies as the way in. Nothing is offered until invitations and access policies have loaded. Invited users and organisation managers can reach a meeting the server won't show yet, others are sent home, and failing to load access policies can be retried
- Meeting page: opening a meeting the server won't show leads to the join page when the user has a way in - an invitation, an active access policy or managing the organisation - instead of the 404 page or a permission error
- Vuetify components follow the selected language, including built-in texts and collation when sorting data tables
- Errors are shown in dialogs or inline instead of alert snackbars, and native browser alerts are replaced with app dialogs
- Forms show both field and non-field errors, including in duration inputs
- Contact info control panel is hidden when contact info is unavailable from the API
- Organisation roles: the role to add can be selected
- Bugfix: users could remove their own moderator role in a meeting, or their own organisation manager role. Removing oneself from a meeting or organisation is also prevented
- Bugfix: the moderator role was not forced on as required when editing who can change or list a reaction

## 1.4.0 (2026-10-13)

- Login required page: visitors without a session on a page that needs one see a login page in its place, at the same address, instead of a login dialog and a redirect home. Logging in brings them straight back
- Login URLs on the app's own origin are submitted as a CSRF protected POST, as required by social_django. Login URLs on other origins are visited as before, with `next` as a query parameter

## 1.3.0 (2026-10-09)

- Graphical profile control panel: organisation managers can set a profile colour for the app bar (checked for contrast, previewed in a meeting mock-up, confirmed before saving or resetting) and upload an SVG logo
- Organisation logo shown on start pages and the pause screen
- Meeting creation: dialect selection is skipped when no dialects are available
- Room speaker roles: the role to add can be selected
- Agenda reordering disabled with fewer than two agenda items
- Bugfix: rooms were shown as not configured when the meeting had no agenda yet; the control is now disabled instead

## 1.2.2 (2026-10-06)

- Login error messages are no longer truncated

## 1.2.1 (2026-09-29)

- Terms of service without global terms: the control panel is hidden when there are no global terms, and the accept page shows the organisation's terms on their own

## 1.2.0 (2026-09-29)

- Terms of service: logins paused by the backend for terms acceptance land on a new accept page showing the global terms and the organisation's addition, then resume the login on acceptance
- Organisation control panel: roles, contact info and terms of service moved here from tabs on the home page, with panels flagging when they need attention
- Terms of service control panel: organisation managers can publish new versions of the organisation's addition, correct existing ones and browse the version history

## 1.1.0 (2026-09-28)

- Multiple login providers: organisations can offer several ways to sign in, replacing the single `login_url`/`id_host`. Users can link and unlink login methods on their profile, and a new link account page lets someone signing in with a new provider connect it to an existing account (or cancel)
- Member ID invitations: meeting invites can be sent by member ID, and a user's member IDs are listed on their profile
- Links in rich text are sanitized, allowing only safe protocols or root-relative paths and prefixing `https://` when the protocol is missing
- Split plenary view: resizing adjustments, and a notice when the window is too narrow to fit both panes
- Opening a modal or query dialog from a menu no longer keeps the menu from closing
- Bugfix: the next queued modal was hidden when a `DefaultDialog` closed

## 1.0.2 (2026-09-22)

- Bugfix: tags were lost when editing an agenda item without body text

## 1.0.1 (2026-09-14)

- Bugfix: login button on the start page stretched to fill the column for signed-out visitors

## 1.0.0 (2026-09-14)

- New socket module replacing `envelope-client`: channels are defined once as objects
- Channel state bundles: a channel's initial state is held back until complete and applied in one tick, with delivery progress reported along the way
- Loading framework: routes declare what they need via `meta.load` requirements (meeting, meeting list, rooms, agenda items, electoral registers), replacing `useMeetingChannel`, `useLoader` and `readyToLoadEvent`
- App boot fetches now run from `main.ts` before the first navigation, with the splash screen showing loading progress
- Not found pages for missing meetings and other content
- Logging out elsewhere closes the socket and is handled by the app
- Organisation updates now arrive on an automatic channel
- Rules: starting polls requires both the meeting and the relevant agenda item to be ongoing, enforced in every view
- Rules: electoral registers can only be created while the meeting is ongoing
- Meeting cloning: user notes option only available when cloning
- Bugfix: Group selection only shown to users who can change groups
- Bugfix: selected invites weren't cleared from the invite list upon deletion [#433](https://github.com/VoteIT/voteit_frontend/issues/433)
- Bugfix: deleted users didn't trigger permission denied dynamically

## 0.47.0 (2026-08-17)

- REST API migration: All calls except channel subscriptions now use REST instead of WebSocket
- Error handling refactoring: `alertOnError` removed in favour of explicit handling, with new `handled()` and `handler()` helpers in `useErrorHandler`
- Axios replaced by native `fetch` in the REST client, removing a runtime dependency
- Performance: content stores now use `shallowReactive` and index frequently queried keys via a new `IndexedMap`, cutting reactivity overhead and repeated lookups in large meetings

## 0.46.0 (2026-06-18)

- State machine refactoring: transitions, conditions, and validators are now handled in a unified way, with validators registered per state machine
- Available events now computed in frontend instead of fetching available from API.
- Group management: bulk deletion of groups and participant filtering by group role
- Tables: invites, meeting groups, and the role matrix now use Vuetify data tables
- Import/export control panel: unified page for importing content into upcoming meetings, exporting meeting content, and downloading data files
- Bugfix: poll creation could get stuck in a working state when creation failed

## 0.45.2 (2026-06-11)

- Bugfix: Group import was broken (moved to rest API)

## 0.45.1 (2026-06-05)

- User list: removed user popup and click feedback
- Adjusted default column layout
- Package updates

## 0.45.0 (2026-06-03)

- Invite system rebuilt, allowing simultaneous invites and annotations
- Split mode for sender view: agenda and poll/decision content can now be viewed side by side with a resizable divider
- Token API: moved from hidden developer tool to advanced settings
- Meeting dialect: install/remove dialect via meeting settings
- Passive mode: poll dialog now auto-scrolls to keep active content in view
- Meeting menu: control panel moved to last position
- About VoteIT view
- Developer experience improvements
- Improved poll results (STV, Schulze)

## 0.44.1 (2026-05-25)

- Bugfix: Profile form sent full user object as patch, which caused problem with image field

## 0.44.0 (2026-05-25)

- REST API migration: roles, reactions, room entry/exit, active users, and last-read updates now use REST instead of WebSocket
- Token API: added control panel for inspecting and managing API tokens (hidden developer tool)
- Error handling: Several API errors are now shown in a dialog instead of logged to the console
- Bugfix: EnterLeaveButton was visible in passive mode
- Bugfix: Proposal end text selection in sender view was glitchy

## 0.43.1 (2026-05-20)

- Bugfix: UserPopup wasn't working outside of main meeting views (real-time, etc)

## 0.43.0 (2026-05-12)

- Profile images: users can now upload and crop a profile picture
- New profile page with basic user information
- User popup now shows meeting group memberships
- Real-time view: links to active agenda item(s) [#417](https://github.com/VoteIT/voteit_frontend/issues/417)
- Real-time view: personal notes are shown (unless passive mode is active) [#416](https://github.com/VoteIT/voteit_frontend/issues/416)
- Real-time view: warning shown when user lacks discusser role [#414](https://github.com/VoteIT/voteit_frontend/issues/414)
- Real-time view: vote button is now responsive in size
- Bugfix: deleted polls caused lockup in real-time view [#418](https://github.com/VoteIT/voteit_frontend/issues/418)
- Routes refactoring: modules now register routes dynamically via Vue Router's merging mechanism
- Socket stability: client now pings server on reconnect to verify socket is alive
- Improved switch user interface

## 0.40.1 (2026-04-22)

- Bugfix: Only one browser window / tab allowed to broadcast (token logic)

## 0.40.0 (UNRELEASED)

- Permissions refactoring [#406](https://github.com/VoteIT/voteit_frontend/issues/406)

## 0.39.5 (2026-03-13)

- Find meeting button is now always visible

## 0.39.4 (2026-03-24)

- Realtime/plenary: Add choice to automatically follow agenda item when broadcasting
- Pinia store refactoring
- Bugfix: Stores would sometimes miss messages due to race condition (queue introduced)

## 0.39.3 (2026-03-19)

- Added info on agenda item when discussion is closed
- Retracted proposals not counted in agenda menu
- Speaker handling now warns about open speaker lists in other rooms
- Fix proposal retract rule (only published props)
- Plenary now has link to default agenda item view
- Arrow navigation in plenary now follows active tag filter

## 0.39.2 (2026-03-16)

- Bugfix: Content cleanup before app_state loading would sometimes delete objects incorrectly

## 0.39.1 (2026-03-12)

- Fix i18n mistake in notes app

## 0.39.0 (2026-03-11)

- New notes app, allowing users to add personal notes to proposals
- Meeting menu rewritten

## 0.38.0 (2025-11-26)

_0.37 skipped to keep versions synced w backend_

- Refactoring to login mechanics
- Refactoring to start using Pinia (auth and org stores)
- Navigation drawer refactoring
- /error displays messages from backend (Auth error)
- Reaction buttons edit now has icon search, allowing any material icon

## 0.36.3 (2025-10-22)

- Cleanup of data when receiving channel app_state (envelope client changes)
- Fixed strange spacing for flag buttons
- 3+ flag buttons collapsed into menu when editing

## 0.36.2 (2025-10-17)

- Starting poll in sender view requies broadcasting (suggests take-over)
- Bugfix: Protecting proposal state "voting" when starting poll in plenary view caused problems

## 0.36.1 (2025-10-15)

- Useful info in room quick panel
- Bugfix for ai active speaker transition guard

## 0.36.0 (2025-10-14)

- Invites bulk handling

## 0.34.1 (2025-10-13)

- Start poll forms updated, using sliders or range sliders for poll settings
- Bugfix: Speaker list with genders could possibly crash current speaker list component (vueI18n related)
- Refactoring: Json Schema forms dropped
- TypeScript typing improvements for polls

## 0.34.0 (2025-10-08)

- Addressing issues to do with loading meeting after accepting invitation [#382](https://github.com/VoteIT/voteit/issues/382)
- Bugfix: Tried to subscribe to participant channel when kicked out of meeting

## 0.33.2 (2025-09-23)

- Bugfix: Speaker room form had incorrect initial settings [#379](https://github.com/VoteIT/voteit_frontend/issues/379)
- Bugfix: Agenda Item unread ws not triggered when navigating between agenda items
- Improved pseudo random sort order algorithm

## 0.33.1 (2025-08-27)

- Bugfix: Mathed invites wasn't loaded properly

## 0.33.0 (2025-08-26)

- Dialect support: Main/substitute delegation. (Voting rights comes from main and subst roles in groups. Voters can pass their vote to accessible subst.)
- Bugfix: Couldn't close agenda item if it had speaker list(s)

## 0.32.0 (2025-08-11)

- Speaker lists refactoring
- Bug reports module removed
- Gender priority speaker list method added
- Entering speaker list in closed meeting no longer allowed [#377](https://github.com/VoteIT/voteit_frontend/issues/377)

## 0.31.0 (2025-06-05)

- Do not allow adding currently speaking user to speaker list
- Changes to stop speaker API (no need to send user id)

## 0.30.3 (2025-06-03)

- NPM package updates
- Bugfix: Last read on Agenda Items didn't update when leaving AgendaItemView
- Bugfix: Proposal text selection was not sent in decisions tab

## 0.30.2 (2025-05-11)

- Bugfix: Text size for normal proposals in real-time view [#376](https://github.com/VoteIT/voteit_frontend/issues/376)

## 0.30.1 (2025-04-05)

- Bugfix: Dropdown btn texts was blank (title instead of text)

## 0.30.0 (2025-04-02)

- Meeting components (active, etc) are now fully reactive through sockets
- Bugfix: join meeting as moderator didn't work if meeting had no join policies

## 0.29.5 (2025-03-10)

- Improved spacing and positions on proposal and discussion posts buttons
- Bugfix: Participant group tab totals footer was improperly offset [#361](https://github.com/VoteIT/voteit_frontend/issues/361)
- Show login info and button for unauthenticated users on meeting join page
- "next" query param added to login url
- Refactoring of tag click logic using provide/inject of click handler
- Refactoring and fixes to meeting join page

## 0.29.4 (2025-02-19)

- Design fix for proposals in poll cards for finished polls
- Bugfix: Lists and block quotes should not be allowed in restricted richtext editor (proposals, etc)

## 0.29.3 (2025-02-18)

- Bugfix: Disable keynav in speaker management when in user serach input field

## 0.29.2 (2025-02-11)

- Bugfix: Support Quill list formats

## 0.29.1 (2025-01-23)

- Allow displaying full proposal text on diff proposals

## 0.29.0 (2024-12-16)

- Use bulk change/delete messages in agenda edit

## 0.26.12 (2024-11-08)

- Allow starting repeated Schulze poll with 2 proposals+deny
- Bugfix: Keyboard nav in plenary view disabled input fields in modals

## 0.26.11 (2024-11-07)

- Some richtext editor issues resolved

## 0.26.10 (2024-11-04)

- Bugfix: menu crashed for agenda item title w/o latin chars (slugify)
- Bugfix: Hidden result dialog had double close buttons

## 0.26.9 (2024-10-17)

- Minor bugfixes regarding Richtext editing

## 0.26.8 (2024-10-16)

- Plenary keyboard navigation exceptions (on keymod or when target is in overlay or .no-keynav)
- Meeting minutes now defaults to showing only approved proposals
- Dependecy updates (npm audit fixes)
- Bugfix: Richtext editor allowed empty tags

## 0.26.7 (2024-10-07)

- Left and right separately scrolled in real-time view
- Ask participants to confirm setting as non-active in meeting
- Ask in real-time view if user is active in meeting

## 0.26.6 (2024-09-17)

- Bugfix: Electoral register fetch rewritten to avoid self-DDOS when starting polls

## 0.26.5 (2024-08-27)

- Fix: Poll body HTML was incorrectly rendered

## 0.26.4 (2024-06-05)

- Author user names were not displayed in MinutesView

## 0.26.3 (2024-04-22)

- Update html lang attribute dynamically to reflect selected locale
- Safari UI fixes for menu

## 0.26.2 (2024-04-02)

- Manual Electoral Register weight input fixed (min-width)
- User count added to name column in role matrix
- Replace buttons with switches in group tab and room control panel

## 0.26.1 (2024-03-25)

- Bugfix: Could not show invite annotations
- Hide proposal dropdown menu if no actions available

## 0.26.0 (2024-03-11)

- Drop presence check component

## 0.25.2 (2024-03-06)

- Bugfix: Text size selection in real-time view now changes size of all proposal text. [#357](https://github.com/VoteIT/voteit_frontend/issues/357)
- Proposal highlighting in real-time view improved. [#358](https://github.com/VoteIT/voteit_frontend/issues/358)
- Bugfix: Make all text ordering case insensitive.

## 0.25.1 (2024-03-05)

- Agenda order moved to modal, to fix upwards scrolling bug. [#353](https://github.com/VoteIT/voteit_frontend/issues/353)
- Long poll titles now breaks line in real-time voting modal. [#354](https://github.com/VoteIT/voteit_frontend/issues/354)
- User can now expand to show all closed polls in real-time voting modal. [#355](https://github.com/VoteIT/voteit_frontend/issues/355)
- Login button disabled if organization is not active. [#356](https://github.com/VoteIT/voteit_frontend/issues/356)

## 0.25.0 (2024-03-04)

Entering speaker list and voting in real-time view.

- Users can now enter and leave currently active speaker list in real-time view.
- New _projector mode_ in real-time view to disable interaction (enter/leave sl and voting) and follow broadcast completely.
- Moderators will get an option to activate _projector mode_ when entering real-time view.
- New poll modal in real-time view that allows voting and looking at results. Opens autmatically when a poll is broadcasted.
- Poll statuses (progress) are now sent to all on meeting channel. Follow voting-buttons removed.
- Broadcast view shows ongoing polls progress in menu.
- New feature in broadcast- and real-time views to send selection of text and highlight proposals.

## 0.24.1 (2024-02-29)

- Fix new bug in 0.24, when posting multiple proposals

## 0.24.0 (2024-02-29)

Updates to group posting and group display on speakers.

- Toggles for post_as and show_on_speaker in group list [#349](https://github.com/VoteIT/voteit_frontend/issues/349) [#350](https://github.com/VoteIT/voteit_frontend/issues/350)
- Display group membership(s) on members in speaker lists [#351](https://github.com/VoteIT/voteit_frontend/issues/351)
- Users can now choose to post as themselves, as member of any group they're member in, or as group [#352](https://github.com/VoteIT/voteit_frontend/issues/352)
- Proposal edit modal no longer persistent, unless proposal is actively being edited.

## 0.23.1 (2024-02-22)

- Bug fix: Show correct values in groups "in current ER" count [#348](https://github.com/VoteIT/voteit_frontend/issues/348)

## 0.23.0 (2024-02-21)

- Add "other tags" to empty broadcast/decisions view
- Display alert for org managers on organisation home if contact information required check
- Copy join link now uses link to join page
- Allow deleting rooms with no speakers on any of it's speaker lists. (Backend does check)
- Bugfix: Add back AppBar to join view
- Bugfix: Meeting NavigationDrawer should open active menus automatically
- Bugfix: Could not add speaker configuration after initially creating room

## 0.22.2 (2024-02-13)

- Bugfix in broadcast view: When selecting approved proposals, they were not selected in broadcast view

## 0.22.1 (2024-02-12)

- Fix problems with creation and deletion of room/speaker settings

## 0.22.0 (2024-02-12)

Introducing VoteIT real-time view.  
Information in swedish: [Project info](https://voteit.se/nyheter/realtidsvy-detta-ar-nytt.html) - [What's new](https://voteit.se/nyheter/realtidsvy-detta-ar-nytt.html)

- Adds meeting rooms, which also configures it's own speaker system.
- Plenary view and speaker handling now moved to broadcasting view.
- Broadcasting / decisions gives useful information and offers actions to move forward.
- Real-time view allows following meeting in real-time, allowing simultaneous display of active speaker list and broadcasted proposals.
- Start meeting is now a guide with multiple steps.
- Multiple updates to dependencies, including Vue and Vuetify.

## 0.21.0 (2023-11-27)

- Allow setting min/max ranked proposals in repeated IRV [#335](https://github.com/VoteIT/voteit_frontend/issues/335)
- Select all proposal states when filtering on tag in Agenda Item view [#336](https://github.com/VoteIT/voteit_frontend/issues/336)
- Display exact time on hover when showing relative times or dates (Moment.vue)

## 0.20.3 (2023-11-17)

- Use tag filters also in plenary view
- Display winning proposal before breakdown in schulze result

## 0.20.2 (2023-11-09)

- Fix bug for adding or replacing voter column in participant list.

## 0.20.1 (2023-11-08)

- Fix mistake with double participant role in ordered list

## 0.20.0 (2023-11-07)

- Role refactoring changes (name changes of meeting roles)
- Font switch (Noto Sans) to fix spacing problem with quotation marks

## 0.19.0 (2023-10-25)

- Support polls with withheld result [#330](https://github.com/VoteIT/voteit_frontend/issues/330)
- Add delete button to RoleMatrix and hide participant role in participant list [#329](https://github.com/VoteIT/voteit_frontend/issues/329)

## 0.18.1 (2023-10-18)

- Rection button updates (clearer if user interacted)
- Handle user invalidated message from backend [#327](https://github.com/VoteIT/voteit_frontend/issues/327)
- Handle frontend_version message from backend [#197](https://github.com/VoteIT/voteit_frontend/issues/197)

## 0.18.0 (2023-10-09)

- WebSocket / Envelope integration rewritten, using `envelope-client` library.
- Added flag button in reaction buttons [#324](https://github.com/VoteIT/voteit_frontend/issues/324)
- Reaction buttons can now be displayed in polls and on plenary view
- Reaction buttons can now be used as vote templates in applicable methods
- Reaction buttons can now only be modified or interacted with in upcoming or open meetings
- Improved permission handling when loading meeting user has no access to [#321](https://github.com/VoteIT/voteit_frontend/issues/321)
- Agenda display mode dropped from AgendaItemView [#323](https://github.com/VoteIT/voteit_frontend/issues/323)
- Show generic VoteIT information if domain has no organisation [#320](https://github.com/VoteIT/voteit_frontend/issues/320)
- Reply function for discussion posts [#304](https://github.com/VoteIT/voteit_frontend/issues/304)
- Simple keyboard navigation in speaker management [#322](https://github.com/VoteIT/voteit_frontend/issues/322)
- Translation refactoring, allowing correct function of extractLocales, correct workflow names based on context and easier pluralization. [#325](https://github.com/VoteIT/voteit_frontend/issues/325)
- Fix null issue when clearing search in invite filter [#297](https://github.com/VoteIT/voteit_frontend/issues/297)
- Fix null issue when clearing dialect or er method blocked meeting creation

## 0.17.3 (2023-09-07)

- Add simple keyboard navigation to Plenary view

## 0.17.2 (2023-09-04)

- Fix Repeated Schulze creation form [#221](https://github.com/VoteIT/voteit_frontend/issues/221)
- Always fetch available transitions when opening workflow menu [#316](https://github.com/VoteIT/voteit_frontend/issues/316)

## 0.17.1 (2023-08-22)

- New validation rule for tabbed text imports (equal column count)
- Disable alert for ping request timeout

## 0.17.0 (2023-06-19)

Optimizations for large meetings.

- Agenda Item body is now a separate content, sent on Agenda channel [#199](https://github.com/VoteIT/voteit_frontend/issues/199)
- Unnecessary user data dropped from API (full name calculated) [#312](https://github.com/VoteIT/voteit_frontend/issues/312)

## 0.16 (UNRELEASED)

- Function to show ballot for poll in Plenary view [#90](https://github.com/VoteIT/voteit_frontend/issues/90)
- Display ordering setting and disabled ballot for private and upcoming polls [#286](https://github.com/VoteIT/voteit_frontend/issues/286)
- Allow selecting proporal order in start poll view [#307](https://github.com/VoteIT/voteit_frontend/issues/307)
- Organisation managers can edit organisation contact information on organisation page tab [#308](https://github.com/VoteIT/voteit_frontend/issues/308)
- Added editable contact info to organisation page [#309](https://github.com/VoteIT/voteit_frontend/issues/309)

## 0.15.0 (2023-05-25)

### Changed

- Handle invite annotations (display, add, clear)
- Invite form displays result instead of closing modal

## 0.14.3 (2023-05-13)

- Bugfix: Speaker priority max value off by one (historic reasons)
- Bugfix: Tag click in plenary should use state filter

## 0.14.2

### Changed

- Select type of invitation before adding invites (error handling + prepares for mixed invites) [#290](https://github.com/VoteIT/voteit_frontend/issues/290)
- New API data structure for adding invitations

### Fixed

- Modifying Agenda Item or adding/removing proposals deselected proposals in Plenary View [#291](https://github.com/VoteIT/voteit_frontend/issues/291)
- Tag clicks in Plenary View selected proposals from other Agenda Items [#292](https://github.com/VoteIT/voteit_frontend/issues/292)

## 0.14.1

- Bugfix: Copy invitation user data updated to match new data structure (supports multiple types of user data)

## 0.14.0

- Add dialect support for delegating group votes [#284](https://github.com/VoteIT/voteit_frontend/issues/284)
- Rewritten, more efficient, functions for handling server time

## 0.13 (dev)

- New data structure for invites [#268](https://github.com/VoteIT/voteit_frontend/issues/268)
- Transitions in Plenary view protected from double-click [#255](https://github.com/VoteIT/voteit_frontend/issues/255)
- Enforced form rules in poll start view [#269](https://github.com/VoteIT/voteit_frontend/issues/269)
- Fix problem where invite form remained disabled when modified [#236](https://github.com/VoteIT/voteit_frontend/issues/236)

## 0.12.7

- Bugfix: Server ahead calculation based on Date header used incorrect date format and did not handle parsing errors.

## 0.12.6

- User roles and meeting groups now displayed in user menu when in meetings [#277](https://github.com/VoteIT/voteit_frontend/issues/277)
- Edit and display text body and tags for meeting groups [#273](https://github.com/VoteIT/voteit_frontend/issues/273)
- Action to purge active status for inactive users in control panel [#267](https://github.com/VoteIT/voteit_frontend/issues/267)
- Add control for workflow state to Plenary view [#257](https://github.com/VoteIT/voteit_frontend/issues/257)
- Add named speaker lists and edit spekar list names in speaker management view [#271](https://github.com/VoteIT/voteit_frontend/issues/271)
- Bugfix: All users got choice to post as all groups [#278](https://github.com/VoteIT/voteit_frontend/issues/278)

## 0.12.5

Bugfix release

- Fixed problem with locale imports and missing translation keys due to vite export method
- Implemented form validation rules for startpoll settings [#269](https://github.com/VoteIT/voteit_frontend/issues/269)
- Fixed issue where invitation form stayed disabled when modified [#236](https://github.com/VoteIT/voteit_frontend/issues/236)
- Added Loading indication to invites page [#212](https://github.com/VoteIT/voteit_frontend/issues/212)
- Protect from double-click on transitions in plenary view [#255](https://github.com/VoteIT/voteit_frontend/issues/255)

## 0.12.4

- Import and export of meeting groups [#265](https://github.com/VoteIT/voteit_frontend/issues/265)

## 0.12.3

- Simplify selection of Electoral Register [#266](https://github.com/VoteIT/voteit_frontend/issues/266)

## 0.12.2

Bugfix release

- Fixed several poll result components that broke in 0.12 release

## 0.12.1

Bugfix release

- Fixed date conversion problem causing issues for "find meeting" function

## 0.12.0

Support for meeting dialects and using meeting groups to define voting rights and setting Electoral Register. (Skipping 0.11 to sync with backend version)

- Allow selecting a meeting dialect when starting a meeting [#224](https://github.com/VoteIT/voteit_frontend/issues/224)
- Use Electoral Register definitions loaded from API [#225](https://github.com/VoteIT/voteit_frontend/issues/225)
- Dynamic role columns in participant list [#226](https://github.com/VoteIT/voteit_frontend/issues/226)
- Sometimes restrict ability to change Electoral Register method [#227](https://github.com/VoteIT/voteit_frontend/issues/227)
- Dialect role selection in meeting groups [#229](https://github.com/VoteIT/voteit_frontend/issues/229)
- Active users component (better alternative to presence check) [#232](https://github.com/VoteIT/voteit_frontend/issues/232)
- Allow manually triggering Electoral Register creation [#241](https://github.com/VoteIT/voteit_frontend/issues/241)
- Major overhaul of Control Panel (Multiple issues)
- Presence check is now a component (default off) [#260](https://github.com/VoteIT/voteit_frontend/issues/260)
- Allow user to select language (en and sv supported) [#222](https://github.com/VoteIT/voteit_frontend/issues/222)
- Improved visaualization of STV results

## 0.10.3

- Show "Add user" in meeting only for organisation managers [#242](https://github.com/VoteIT/voteit_frontend/issues/242)
- Add save to agenda item ordering [#244](https://github.com/VoteIT/voteit_frontend/issues/244)
- Auto-truncate long text proposal titles [#233](https://github.com/VoteIT/voteit_frontend/issues/233)
- Fix long ordered lists (ol) in rich text [#230](https://github.com/VoteIT/voteit_frontend/issues/230)

## 0.10.2

- Tag editing for proposals now work as for discussion posts [#238](https://github.com/VoteIT/voteit_frontend/issues/238)
- Plenary view subscribes to AI channel (fixes problem with proposal text tags availability) [#237](https://github.com/VoteIT/voteit_frontend/issues/237)
- Dev migrated from Webpack to Vite [#234](https://github.com/VoteIT/voteit_frontend/issues/234)

## 0.10.1

- Organisation or meeting title in app bar
- User API logic to determine of moderator can change meeting state

## 0.10.0

- Add `deleting` state to meetings
- Allow filtering on meeting states in Find meeting [#219](https://github.com/VoteIT/voteit_frontend/issues/219)
- Rename Settings to Control panel
- Add Export from meeting in Control panel, closed [#218](https://github.com/VoteIT/voteit_frontend/issues/218)

## 0.9.6

### Changed

- PollsView (listing) now keeps open poll states in history, making back navigation nicer.

### Fixed

- Reset vote data when switching poll, fixed [#217](https://github.com/VoteIT/voteit_frontend/issues/217)

## 0.9.5

Skipped patch version numbers, due to high number of changes.

### Changed

- Loader now waits for channel subscriptions [#140](https://github.com/VoteIT/voteit_frontend/issues/140)
- Added loading spinner on AI discussions while waiting for channel subscription [#140](https://github.com/VoteIT/voteit_frontend/issues/140)
- Limit bug reporting function to meeting moderators, closed [#208](https://github.com/VoteIT/voteit_frontend/issues/208)
- Added print button to minutes page, closed [#205](https://github.com/VoteIT/voteit_frontend/issues/205)
- UserSearch rewritten using VAutocomplete, closed [#200](https://github.com/VoteIT/voteit_frontend/issues/200)

### Fixed

- Fix order of years on organisation page "Find meeting", fixed [#210](https://github.com/VoteIT/voteit_frontend/issues/210)
- Crucial buttons got double-click protection, fixed [#201](https://github.com/VoteIT/voteit_frontend/issues/201)
- Fix DurationInput (values were strings, but handled as numbers), fixed [#206](https://github.com/VoteIT/voteit_frontend/issues/206)
- Allow clicking checkmark icon to toggle voter in manual Electoral Register form, fixed [#196](https://github.com/VoteIT/voteit_frontend/issues/196)

## Previous preleases

For info on previous releases, see [Closed Milestones](https://github.com/VoteIT/voteit_frontend/milestones?state=closed) on GitHub project.
