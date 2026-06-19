import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
import threading
from flask import Flask, jsonify, render_template

app = Flask(__name__)

# Feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache for parsed feed data
cache_data = None
cache_lock = threading.Lock()
cache_expiry = 900  # 15 minutes in seconds
last_fetch_time = None

def parse_html_content(content_html):
    """
    Parses the Atom entry's HTML content, splitting it into separate release items
    based on the <h3> headers (e.g., <h3>Feature</h3>, <h3>Issue</h3>, etc.).
    """
    if not content_html:
        return []
    
    # Clean up whitespace and linebreaks
    content_html = content_html.strip()
    
    # Find all h3 headings and their locations
    matches = list(re.finditer(r'<h3>(.*?)</h3>', content_html, re.IGNORECASE))
    
    if not matches:
        return [{
            "type": "General",
            "html": content_html
        }]
    
    notes = []
    for i in range(len(matches)):
        start_idx = matches[i].end()
        end_idx = matches[i+1].start() if i + 1 < len(matches) else len(content_html)
        
        note_type = matches[i].group(1).strip()
        note_html = content_html[start_idx:end_idx].strip()
        
        # Clean up any trailing/leading empty tags or newlines
        notes.append({
            "type": note_type,
            "html": note_html
        })
        
    return notes

def fetch_and_parse_feed():
    """
    Fetches the Atom feed from FEED_URL and parses it into a structured list of entries.
    """
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        parsed_entries = []
        
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns)
            entry_id = entry.find('atom:id', ns)
            updated = entry.find('atom:updated', ns)
            link_elem = entry.find('atom:link', ns)
            content = entry.find('atom:content', ns)
            
            title_text = title.text if title is not None else ""
            id_text = entry_id.text if entry_id is not None else ""
            updated_text = updated.text if updated is not None else ""
            
            link_href = ""
            if link_elem is not None:
                link_href = link_elem.attrib.get('href', '')
                
            content_html = content.text if content is not None else ""
            
            notes = parse_html_content(content_html)
            
            parsed_entries.append({
                "date": title_text,
                "id": id_text,
                "updated": updated_text,
                "link": link_href,
                "notes": notes,
                "raw_html": content_html
            })
            
        return {
            "success": True,
            "fetched_at": datetime.now().isoformat(),
            "entries_count": len(parsed_entries),
            "entries": parsed_entries
        }
        
    except Exception as e:
        print(f"Error fetching/parsing feed: {e}")
        return {
            "success": False,
            "error": str(e),
            "fetched_at": datetime.now().isoformat(),
            "entries_count": 0,
            "entries": []
        }

def get_feed_data():
    """
    Thread-safe helper to retrieve feed data. Serves from cache if valid,
    otherwise fetches new data and updates the cache.
    """
    global cache_data, last_fetch_time
    
    now = datetime.now()
    
    with cache_lock:
        # Check if cache is valid and not expired
        if cache_data and last_fetch_time and (now - last_fetch_time).total_seconds() < cache_expiry:
            return cache_data
            
        # Fetch new data
        print("Fetching fresh data from BigQuery Release Notes feed...")
        new_data = fetch_and_parse_feed()
        
        # Update cache if fetch was successful, or if we have no cache yet
        if new_data["success"] or not cache_data:
            cache_data = new_data
            last_fetch_time = now
            
        return cache_data

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    data = get_feed_data()
    return jsonify(data)

@app.route('/api/refresh')
def api_refresh():
    """Force refresh the cache and return fresh data"""
    global last_fetch_time
    with cache_lock:
        last_fetch_time = None  # Invalidate cache
    data = get_feed_data()
    return jsonify(data)

if __name__ == '__main__':
    # Default port is 5000
    app.run(debug=True, host='0.0.0.0', port=5000)
