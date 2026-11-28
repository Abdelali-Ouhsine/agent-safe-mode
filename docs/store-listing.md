# Agent Safe Mode: Web Store listing

Updated for **v0.2.0** (manifest, background.js, popup.js, risk.js). New since v0.1: the agent takeover guard (pauses other AI agents while you work with one), agents matched by store ID, and the notifications permission. Anything marked **\[GUESS\]** is not backed by the code or PDF; anything in **\[FILL IN\]** needs your details. The upload zip is agent-safe-mode-v0.2.0-webstore.zip in the project files.

## 1. Store listing

**Name** (max 75 characters) Agent Safe Mode

**Short description** (max 132 characters, same as the manifest) Find extensions that can break or hijack your browser AI agent, and switch them off with one click while the agent works.

**Category** **\[GUESS\]**: Privacy & Security (alternative: Tools).

**Language**: English. **\[GUESS\]** You could add Arabic later, since the explainer already has an Arabic version.

**Detailed description**

AI agents in the browser now click, type and fill in forms for you. They share the browser with all your other extensions, and some of those extensions (ad blockers, VPNs, translators, coupon tools) can change the pages and the network traffic the agent relies on. The agent then misreads the page, clicks the wrong thing, or fails the task. A malicious extension could even tamper with what the agent sees.

The usual advice is "disable other extensions that might interfere", without saying which ones. Agent Safe Mode tells you which ones and switches them off for you.

How it works:

- Scan: lists your installed extensions and their permissions.
- Rate: gives each one a risk level (High, Medium, Low, Safe) with the reasons in plain language.
- Safe Mode on: one click switches off the risky extensions while your agent works. The icon shows "ON".
- Agent guard: if another AI agent extension is on, or gets switched on during your session, Safe Mode pauses it so it can't take over the tabs your agent is using. You get a notification with a "Let it run" button.
- Safe Mode off: one click turns back on only the extensions Safe Mode switched off or paused. Nothing else is touched.

You stay in control:

- Choose what gets switched off: High risk only, or High + Medium (default).
- Tick "Keep on" for any extension you trust.
- Pick the agent you're working with. Other agents are paused, or choose "Only warn me" to be told without pausing anything.
- Official agent extensions are recognised by their Web Store ID, not their name, so lookalikes are not trusted.

Private by design:

- Only three permissions: management, storage and notifications.
- It cannot read websites, chats or passwords.
- It sends no data anywhere. Everything stays on your device.

Limits:

- It judges extensions by their permissions, not their behavior. A High rating means an extension is able to interfere, not that it is malicious.
- The agent guard only sees agents that are extensions. Agents built into the browser or that are separate browsers can't be paused.
- Extensions managed by your organization's admin cannot be switched off.
- Built and tested for Chrome. **\[GUESS\]** Other Chromium browsers (Edge, Brave, Opera) are untested, so the listing doesn't claim them.

**\[GUESS\] Wording choices to check:**

- I left out the BragJack research and the CVE numbers from the explainer. I couldn't verify them, and reviewers may question security claims they can't check.
- I didn't name Claude, Gemini, Copilot or Comet in the description. Naming other companies' products can be read as implying endorsement or as keyword stuffing. If you want them, one line such as "Works alongside agent extensions such as …" is the safest form.

**Images you still need \[FILL IN\]:** 128×128 icon (exists: icons/icon128.png), at least one 1280×800 or 640×400 screenshot (docs/popup.png is a starting point but must be resized), optional 440×280 small promo tile.

## 2. Privacy practices tab

**Single purpose** Agent Safe Mode has one purpose: to protect a browser AI agent while it works, by temporarily switching off the extensions that can interfere with it (including other AI agents that could take over its tabs) and switching them back on afterwards.

**Permission justifications**

- **management**: Needed to read the list of installed extensions and their declared permissions (to rate their risk and recognise AI agent extensions), and to switch selected extensions off and back on when the user turns Safe Mode on or off. It also lets the extension notice when another AI agent is switched on or installed during a session, so it can pause it, and when an extension is uninstalled, so it stops tracking it. This is the extension's core function and cannot be done without this permission.
- **storage**: Used to save the user's settings and session state on their own device: whether Safe Mode is on, which extensions it switched off or paused (so exactly those are turned back on), the "Keep on" list, the chosen risk level, the agent the user is working with, and the pause-or-warn choice. Nothing is synced or sent off the device.
- **notifications**: Used to tell the user, with a system notification, when Safe Mode pauses another AI agent or detects a second agent during a session. The notification has a "Let it run" button so the user can bring the paused agent back at once. Notifications are created locally and contain only extension names.
- **Host permissions**: none requested.

**Remote code**: No, I am not using remote code. All JavaScript is packaged in the extension (popup.js, risk.js, background.js).

**Data usage**: Tick none of the data categories. **\[GUESS\]** The extension reads the list of installed extensions, but it never transmits it, and the Web Store counts data as "collected" only when it leaves the device. If a reviewer pushes back, the closest category would be "Website content" or none; the list of extensions isn't a named category.

Then certify all three statements: you don't sell or transfer user data to third parties, you don't use it for purposes unrelated to the single purpose, and you don't use it for creditworthiness or lending.

**Privacy policy URL \[FILL IN\]**: host section 3 at a public URL (for example a GitHub Pages page or a Google Sites page).

**\[GUESS\] Review note**: the management permission shows users a "Manage your apps, extensions, and themes" warning and may lead to a longer review. The justifications above are written to answer that. Switching off other companies' AI agents may also draw a reviewer's attention, so the single purpose names it openly.


The privacy policy itself is in [PRIVACY.md](../PRIVACY.md).

**\[GUESS\] Limited Use statement**: the Web Store doesn't require one for an extension that collects no data, so I left it out. Add one only if a future version collects data.
