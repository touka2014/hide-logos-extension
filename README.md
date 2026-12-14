# Hide Logos Extension: Per-Site Privacy & Distraction Control

> A lightweight Chrome Extension that gives users full control over hiding website logos and tab favicons on a per-site basis.

![Manifest Version](https://img.shields.io/badge/Manifest-V3-blue)
![Platform](https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Brave-green)
![Status](https://img.shields.io/badge/Status-Stable-success)

English · [简体中文](README.zh-CN.md)

## 📖 Overview

**Hide Logos** is a browser extension that lets you selectively hide website logos and browser tab favicons, with optional tab title masking. Nothing is hidden by default — you decide which sites to clean up, either individually or via global defaults.

Whether you're working in a public space, sharing your screen, or simply want a cleaner browsing experience, this extension provides granular, per-site control through a clean popup interface.

## ✨ Key Features

*   **🎯 Per-Site Control**: Independently toggle preset logo, tab icon and tab title hiding for each website you visit.
*   **🖱️ Custom Logo Picker** — Click a logo and the extension remembers it for this website.
*   **📌 Manage Picks (v3.2.0)** — See which picks are hidden on this page. Locate, replace or remove any pick, or undo a new pick right on the page.
*   **⏸️ Temporary Pause** — Show the original page in one tab until you resume hiding or reload.
*   **📦 Local Backup** — Save settings and picks to a JSON file. Restore missing items while keeping existing entries.
*   **🌐 Global Defaults**: Set baseline preferences that apply to all sites without custom overrides.
*   **🔕 Off by Default**: No sites are affected until you explicitly enable hiding — zero surprises.
*   **🚫 Generic Logo Detection**: Optionally match common logo patterns in headers and navigation.
*   **⚡ Real-Time Updates**: Changes apply instantly without requiring a page reload.
*   **🔒 Privacy-First Design**: Logo matching runs in the browser. The extension has no analytics or external rule downloads.
*   **💾 Persistent Settings**: Preferences and picked selectors use Chrome’s sync storage and may sync with your browser account.
*   **🌏 English and Simplified Chinese** — The interface follows your browser’s language, with English as the fallback.

## 🛠 Supported Platforms

The extension includes **optimized CSS rules** for the following sites:

*   **YouTube** — Hides topbar logo
*   **Google Search** — Hides doodles and main logo
*   **X (formerly Twitter)** — Hides home X/bird logo
*   **Gmail** — Hides header logo
*   **Reddit** — Hides modern and classic home logos, plus branding on supported sign-in, verification and network-block pages

Additionally, a **generic ruleset** matches common logo markers in headers and navigation when **Preset page logos** and **Generic logo rules** are both on. On other sites, you can also pick a specific logo yourself.

## 🚀 Installation (Developer Mode)

You can install the extension manually in Chromium 109 or later. No build step is required.

1.  **Clone or Download** the release you want. Extract the extension ZIP from **Assets**, or clone the repository and check out the corresponding release tag. [GitHub Releases](https://github.com/touka2014/hide-logos-extension/releases)
    ```bash
    git clone https://github.com/touka2014/hide-logos-extension.git
    ```
2.  Open your browser and navigate to the Extensions management page:
    *   Chrome: `chrome://extensions/`
    *   Edge: `edge://extensions/`
3.  Enable **Developer mode** (toggle in the top-right corner).
4.  Click **Load unpacked**.
5.  Select the cloned/downloaded directory containing `manifest.json`, then refresh your website tabs.

**Updating from v3.0.0 or v3.1.0** — Replace the files in the same folder you originally loaded, click **Reload** on the extension card, and refresh your tabs to keep your settings.

## 📖 Usage

1.  Navigate to the website you want to configure.
2.  Click the extension icon in the browser toolbar. The popup shows the current site's hostname.
3.  Click **Hide logo & tab icon** to enable both, or toggle the **per-site** switches individually.
    *   **Preset page logos** — Hides logos matched by the site's built-in rules.
    *   **Tab icon** — Replaces the current site's favicon with a transparent pixel.
    *   **Tab title** — Shows `Page` or `页面` until you switch it off.
4.  Under **More settings**, optionally configure **Global defaults** to set the baseline behavior for all sites.
5.  Click **Use global defaults for this website** to remove per-site overrides and fall back to the global settings.

> **Note:** Per-site settings always take priority over global defaults. Resetting the switches preserves your manual picks.

### Pick and manage logos (v3.2.0)

1.  Choose **More settings → Pick a logo to hide**. On sites without a preset, you can also start at the top of the popup. Click when the outline surrounds the logo. **Esc** or **Cancel** exits without saving.
2.  Click **Undo** at the bottom of the page to correct a new pick. Later, use **More settings → Undo last pick** to remove the most recent pick for this site. Repeat to undo earlier choices.
3.  Open **More settings → Manage picks** to check each pick on this page. Choose **Locate** to see its position, **Pick again** to replace it, or **Remove** to delete it. Canceling a replacement keeps the original pick.
4.  “No match here” can mean the logo is absent from this page or still loading. Reopen the popup after the page loads to check again. If the website has changed, pick the logo again.

To see the original page, click **Show this tab temporarily**. Your settings and other tabs stay as they were. Click **Resume hiding** or reload the page to apply your settings again.

The screenshots below are from v3.1.0. On the English MDN CSS page, the wordmark disappears on the next visit and the navigation stays in place.

| Picking the wordmark | After reloading the page |
| --- | --- |
| ![The picker outlines the MDN wordmark and displays its English click and cancel instructions](docs/screenshots/en/pick.png) | ![The same MDN page after reloading, with the wordmark hidden and the navigation visible](docs/screenshots/en/revisit.png) |

<details>
<summary>Show the popup and undo button</summary>

<img src="docs/screenshots/en/popup.png" width="344" alt="English Hide Logos popup for developer.mozilla.org with More settings expanded and Undo last pick available">

</details>

### Back up or restore settings

Under **More settings**, choose **Back up or restore settings** to check sync storage usage. Select **Save a local backup** to download a JSON file. To restore, select **Choose backup file**, review the counts and click **Add missing items**. Existing settings and picks are kept.

The file contains site names and picked selectors, which may include personal information from a page. Keep it private and only import your own backups. If sync storage is full, remove unused picks or reset switches on sites you no longer use.

## 📂 Project Structure

```text
.
├── manifest.json       # Manifest V3 configuration
├── content.js          # Applies settings and reports page status
├── popup.html          # Extension popup UI (per-site + global controls)
├── popup.js            # Popup logic and per-site state management
├── popup.css           # Popup styles
├── backup.html         # Backup and restore page
├── backup.js           # Local export, import preview and merge
├── shared/             # Site matching and per-site settings
├── controllers/        # Logo picker, favicon and tab title masking
├── _locales/           # English and Simplified Chinese messages
├── styles/             # CSS rules for hiding logos
│   ├── youtube.css     # YouTube-specific rules
│   ├── google.css      # Google Search-specific rules
│   ├── gmail.css       # Gmail-specific rules
│   ├── x.css           # X/Twitter-specific rules
│   ├── reddit.css      # Reddit-specific rules
│   ├── picker.css      # Selection outline and picker controls
│   └── generic.css     # Generic rules for any website
├── icons/              # Extension icons
├── docs/screenshots/   # Screenshots for each README language
├── tests/              # Unit and Chromium browser tests
├── README.zh-CN.md     # Simplified Chinese documentation
├── LICENSE             # MIT License
└── README.md           # Documentation
```

## 🔧 Technical Details

*   **Manifest V3**: Requires only the `storage` and `activeTab` permissions. Content scripts run on HTTP(S) pages.
*   **Per-Site Storage**: Each site override and picked selector has its own key in `chrome.storage.sync`. Existing `siteSettings[hostname]` preferences remain readable. A leading `www.` is ignored, while other subdomains have separate settings.
*   **Performance**: CSS hides matching elements, including logos added after navigation. Settings load asynchronously, so a logo can briefly appear on first render.
*   **Error Handling**: The popup reports save failures, tabs that need a refresh and possible icon replacement failures. Check the page and tab bar before sharing your screen. The picker works in the main document. Embedded frames and shadow trees may be out of reach.

## 🤝 Contributing

Contributions are welcome! If you find a bug or want to add support for a new website:

1.  Fork the repository.
2.  Create a feature branch (`git checkout -b feature/AmazingFeature`).
3.  Commit your changes (`git commit -m 'feat: Add support for Facebook'`).
4.  Push to the branch (`git push origin feature/AmazingFeature`).
5.  Open a Pull Request.

To run the tests locally, use a Node.js version supported by `package.json`.

```bash
npm ci
npm test
npx playwright install chromium
npm run test:browser
```

## 📄 License

Distributed under the MIT License. See [LICENSE](LICENSE) for more information.

The article text in the cropped MDN screenshots is by Mozilla Contributors and is reproduced under CC BY-SA 2.5. The captures show the extension outlining and hiding the wordmark. [CSS: Cascading Style Sheets](https://developer.mozilla.org/en-US/docs/Web/CSS) · [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/)
