# TweakTube v1.1.0 — Full Reference

## Settings Inventory (102 Controls)

### Branding (1)
- `premium-branding`: YouTube Premium Logo (cosmetic topbar wordmark replacement; yields automatically when `logo` is enabled)

### General (7)
- `scheduled-videos`: Hide Scheduled Videos
- `live-videos`: Hide Livestreams
- `video-previews`: Hide Video Previews (on hover)
- `video-thumbnails`: Hide Video Thumbnails
- `video-thumbnails-blur`: Blur Video Thumbnails
- `lowercase-title`: Set Video Titles to Lowercase
- `video-meta-data`: Hide Video Views and Posted Time

### Header (7)
- `logo`: Hide YouTube Logo
- `search-bar`: Hide Search Bar
- `immersive-search`: Immersive Search (default: `false`; opens YouTube search in a minimal, blurred fullscreen overlay; yields automatically when `search-bar` is enabled)
- `microphone-search`: Hide Microphone Search Icon
- `create`: Hide Create Icon
- `studio-button`: Add YouTube Studio Icon
- `notifications`: Hide Notifications Icon

### Search Results (1)
- `search-history-thumbnails`: Hide Search History Thumbnails

### Profile Settings (1)
- `profile-sign-out`: Hide Sign Out Button

### Sidebar (24)
- `sidebar`: Hide Sidebar
- `home`: Hide Home Page Button
- `shorts`: Hide Shorts Button
- `subscriptions-panel`: Hide Subscriptions Panel
- `subscriptions`: Hide Subscriptions Button
- `subscriptions-panel-new-indicator`: Hide Subscribed Channel New Indicator (Blue Dot)
- `youtube-music`: Hide YouTube Music Button (Premium)
- `you-panel`: Hide You Panel
- `you`: Hide You Button
- `your-channel`: Hide Your Channel Button
- `history`: Hide History Button
- `playlists`: Hide Playlists Button
- `my-videos`: Hide Your Videos Button
- `courses`: Hide Your Courses Button
- `watch-later`: Hide Watch Later Button
- `liked-videos`: Hide Liked Videos Button
- `transfers`: Hide Downloads Button (Premium)
- `my-clips`: Hide Your Clips Button
- `you-show-fewer`: Hide Show Fewer Button (You Panel)
- `you-show-more`: Hide Show More Button (You Panel)
- `explore-panel`: Hide Explore Panel
- `youtube-panel`: Hide More from YouTube Panel
- `youtube-settings`: Hide YouTube Settings
- `youtube-footer`: Hide YouTube Footer

### Home (14)
- `tabs`: Hide Tabs
- `ads`: Hide Sponsored Content (Videos and Panels)
- `all-videos`: Hide All Videos
- `members-only`: Hide Members Only Videos
- `home-shorts`: Hide Shorts
- `home-posts`: Hide Posts
- `home-news`: Hide Breaking News
- `home-trending`: Hide Trending
- `home-playables`: Hide Playables
- `home-primetime-movies`: Hide Primetime Movies for You
- `playlist-mix`: Hide Mix Playlists
- `podcast-playlist`: Hide Podcasts Playlists
- `viewed-videos`: Hide Already Viewed Videos
- `partially-viewed-videos`: Hide Partially Viewed Videos

### Subscriptions (2)
- `subscriptions-most-relevant`: Hide Most Relevant
- `subscriptions-shorts`: Hide Shorts

### Playlists (2)
- `playlists-watch-later`: Hide Watch Later Playlist
- `playlists-liked-videos`: Hide Liked Videos Playlist

### Search (2)
- `search-shorts`: Hide Shorts
- `search-people-also-searched`: Hide 'People Also Search For' Section

### Trending (1)
- `trending-shorts`: Hide Shorts

### Channel (1)
- `channel-trailer`: Pause Channel Trailer

### Video — Player, Details, Comments & Recommendations (36)
- `video-progress-bar-dot`: [Progress Bar] Hide Dot
- `video-settings-playback-speed`: [Video Settings] Hide Playback Speed Option
- `video-settings-sleep-timer`: [Video Settings] Hide Sleep Timer Option
- `video-suggestion-wall`: Hide Suggestion Wall (End of Video)
- `video-title`: Hide Title
- `video-subscribers`: Hide Subscribers Count
- `video-subscribe-button`: Hide Subscribe Button
- `video-subscribed-button`: Hide Subscribed Button
- `video-join-button`: Hide Join Button
- `video-likes-dislikes`: Hide Likes/Dislikes Buttons
- `video-share`: Hide Share Video Button
- `video-download`: Hide Download Button
- `video-thanks`: Hide Thanks Button
- `video-clip`: Hide Clip Button
- `video-save`: Hide Save Button
- `video-collapsed-buttons`: Hide Collapsed Actions Button (...)
- `stream-show-chat`: Hide Show Chat (Live Streams)
- `video-description`: Hide Description
- `video-views`: Hide Views Count
- `video-people-mentioned-description`: Hide People Mentioned in Description
- `video-chapters-description`: Hide Chapters in Description
- `video-shorts-description`: Hide Shorts in Description
- `video-transcription-description`: Hide Transcription in Description
- `video-channel-links-description`: Hide Channel Links in Description
- `video-live-chat-replay`: Hide Video Live Chat Replay
- `video-summary-ai-generated`: Hide AI-Generated Video Summary
- `video-categories-games`: Hide Categories / Games
- `video-comments`: Hide Comments
- `video-comments-avatars`: Hide Comments Avatars
- `video-comments-replies`: Hide Comments Replies
- `video-ads`: Hide Ads Panel
- `video-offer-module`: Hide Offer Module
- `video-tabs`: Hide Suggested Videos Tabs
- `video-suggested-videos`: Hide Suggested Videos
- `video-suggested-videos-new-badge`: Hide Suggested Videos New Badge
- `video-suggested-shorts`: Hide Suggested Videos Shorts

### Extra Video Options (2)
- `youtube-progress-bar`: Remove Video Progress Bar Gradient
- `video-thumbnail`: Show Thumbnail Next to Video Player

### Downloads (1)
- `download-badge`: Hide Downloaded Badge in Downloads

---

## Firefox Signing & AMO Submission Notes

Standard release builds of Mozilla Firefox (and Firefox-based browsers such as Zen Browser) require cryptographic signing for permanent installation.

- **Listed AMO Submission:** Publishes the extension publicly on `addons.mozilla.org` after review.
- **Unlisted AMO Submission:** Keeps distribution off the public AMO gallery while providing a Mozilla-signed `.xpi` for self-distribution.
- Package `dist/tweaktube-firefox-v<version>.xpi` via `npm run build` and submit it through the [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/).

---

## Technical Architecture & Known Limitations

- **Storage & Sync:** Preferences persist under `tweaktube_settings` in `chrome.storage.local`, sync across open YouTube tabs via `chrome.storage.onChanged`, and support JSON export (`tweaktube-settings.json`), import, and reset.
- **Immersive Search:** Disabled by default (`false`) so existing users keep YouTube's standard search interaction unless enabled under **Header → Immersive Search**. When enabled, clicking or focusing YouTube's search input activates a single fixed `backdrop-filter`-blurred overlay with a centered translucent dark input matching the minimal reference layout (with a CSS blur fallback on `ytd-app`/`ytm-app` when `backdrop-filter` is unavailable) and a conditional magnifying-glass submit icon that appears once text is entered. Clicking YouTube's native clear (`X`) button clears the query before opening empty, normal clicks preserve existing search text, and `Enter` or submit-icon clicks close smoothly immediately without reopening during navigation. No overlay DOM, `MutationObserver`, or active `keydown` interception runs while inactive. Respects `prefers-reduced-motion` and cleans up on `Escape`, backdrop click, `yt-navigate-start`/`yt-navigate-finish`, `popstate`, `pagehide`, and `pageshow`.
- **YouTube Studio Icon Theme:** Dynamically detects YouTube's active dark/light theme via `dark`/`theme`/`data-theme` attributes (with computed background-luminance fallback) and updates `#studio-button-tweaktube` (`#ffffff` dark, `#000000` light) via an attribute-only `MutationObserver` only while enabled.
- **Performance:** Only active rules evaluate on debounced `MutationObserver` batches, and observers disconnect when all rules are off.
- **Known Limitations:** Cosmetic Premium wordmark replacement targets desktop `ytd-topbar-logo-renderer` (`#logo-icon`) and does not modify mobile `m.youtube.com` logo elements. Immersive Search intentionally keeps the overlay minimal without rendering a suggestion dropdown; YouTube's native autocomplete remains intact and returns whenever Immersive Search is closed or disabled. Visibility selectors follow YouTube DOM structure and may need updates when YouTube changes its frontend.
