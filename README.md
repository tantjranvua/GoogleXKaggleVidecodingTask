# BigQuery Release Notes Explorer

A premium, interactive web application to browse, search, filter, and analyze Google Cloud BigQuery release notes. Built using Python Flask and plain vanilla HTML, CSS, and JavaScript.

## Features

- **Sync Feed & Cache Engine**: Automatically fetches and parses Google's BigQuery Release Notes Atom Feed (`https://docs.cloud.google.com/feeds/bigquery-release-notes.xml`). Implements thread-safe in-memory caching to avoid redundant external network requests.
- **Smart Feed Parser**: Parses the feed entries and splits HTML descriptions by headers (`<h3>`) into structured release sub-items, enabling individual categorization (e.g., Features, Announcements, Deprecations, Issues, General).
- **Control & Filter Panel**:
  - Filter notes instantly by category chips.
  - Sort releases chronologically (Newest vs. Oldest).
  - Perform real-time, case-insensitive keyword searches with matching term highlighting.
- **Visual Analytics**: Interactive SVG-based category distribution charts rendering dynamic proportions of note types on the fly.
- **Personal Bookmarks System**: Save release days locally using `localStorage` to bookmark notes to read later.
- **Slide-out Details Drawer**: Click on any release card to slide out a premium details panel, featuring quick access to original Google Cloud documentation, copying text formatted as Markdown, and sharing options.
- **Data Exporting**: Export filtered lists into `JSON` or structured `CSV` formats directly from the UI.
- **Aesthetic Themes**: Smooth toggle between responsive Dark and Light themes with dynamic custom styles.

## Directory Structure

```
newProject/
├── app.py                   # Python Flask web server & feed parser
├── requirements.txt         # Dependencies
├── templates/
│   └── index.html           # SPA structure & HTML layout
├── static/
│   ├── css/
│   │   └── style.css        # Custom CSS variables, themes, animations
│   └── js/
│       └── app.js           # Client application controller
└── README.md                # Project documentation
```

## Getting Started

### 1. Installation
Clone or navigate to the directory and install dependencies:
```bash
pip install -r requirements.txt
```

### 2. Running the Application
Launch the Flask development server:
```bash
python app.py
```

By default, the server runs on `http://127.0.0.1:5000` or `http://localhost:5000`. Open your browser and navigate to the address to view the explorer.
