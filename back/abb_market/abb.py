import requests
import json
from typing import List, Dict
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

# API endpoints
GAMMA_API_URL = "https://gamma-api.polymarket.com"
CLOB_API_URL = "https://clob.polymarket.com"

def fetch_all_events() -> List[Dict]:
    """Fetches all events from Polymarket maintaining volume order"""
    base_url = f"{GAMMA_API_URL}/events"
    all_events = []
    limit = 100
    
    print(f"🔄 Fetching events from Polymarket...")
    start_time = time.time()
    
    def fetch_batch(offset):
        """Fetch a single batch of events"""
        params = {
            "active": True,
            "closed": False,
            "limit": limit,
            "offset": offset,
            "order": "volume",
            "ascending": False
        }
        
        try:
            response = requests.get(base_url, params=params, timeout=15)
            response.raise_for_status()
            events = response.json()
            print(f"  ✓ Fetched batch at offset {offset}: {len(events)} events")
            return events if events else []
        except Exception as e:
            print(f"  ✗ Error fetching at offset {offset}: {e}")
            return []
    
    # Fetch in parallel but maintain order
    offsets = list(range(0, 5000, limit))
    
    with ThreadPoolExecutor(max_workers=5) as executor:
        # Submit all tasks and store futures with their offset
        future_to_offset = {executor.submit(fetch_batch, offset): offset for offset in offsets}
        
        # Collect results in a dictionary keyed by offset
        results = {}
        for future in future_to_offset:
            offset = future_to_offset[future]
            batch_events = future.result()
            if batch_events:
                results[offset] = batch_events
    
    # Reconstruct events in correct order by offset
    for offset in sorted(results.keys()):
        all_events.extend(results[offset])
        
        # Stop when we hit a small batch (no more events)
        if len(results[offset]) < limit:
            break
    
    elapsed = time.time() - start_time
    print(f"✅ Fetched {len(all_events)} events in {elapsed:.1f}s")
    return all_events

def format_event(event: Dict, rank: int) -> Dict:
    """Format a single event with all its data"""
    tags_list = event.get('tags', [])
    markets = event.get('markets', [])
    
    # Convert string values to float
    volume = event.get('volume', 0)
    if isinstance(volume, str):
        try:
            volume = float(volume)
        except (ValueError, TypeError):
            volume = 0
    
    volume_24hr = event.get('volume24hr', 0)
    if isinstance(volume_24hr, str):
        try:
            volume_24hr = float(volume_24hr)
        except (ValueError, TypeError):
            volume_24hr = 0
    
    liquidity = event.get('liquidity', 0)
    if isinstance(liquidity, str):
        try:
            liquidity = float(liquidity)
        except (ValueError, TypeError):
            liquidity = 0
    
    formatted_event = {
        'rank': rank,
        'id': event.get('id'),
        'title': event.get('title'),
        'slug': event.get('slug'),
        'link': f"https://polymarket.com/event/{event.get('slug')}",
        'image': event.get('image') or event.get('icon') or 'https://via.placeholder.com/150',
        'tags': [
            {
                'id': tag.get('id'),
                'label': tag.get('label'),
                'slug': tag.get('slug')
            }
            for tag in tags_list
        ],
        'tag_labels': [tag.get('label') for tag in tags_list],
        'volume': volume,
        'volume_24hr': volume_24hr,
        'liquidity': liquidity,
        'description': event.get('description', ''),
        'end_date': event.get('endDate'),
        'start_date': event.get('startDate'),
        'market_count': len(markets),
        'category': event.get('category'),
        'markets': [
            {
                **market,
                'image': market.get('image') or market.get('icon') or event.get('image') or event.get('icon'),
            }
            for market in markets
        ]
    }
    
    return formatted_event

def save_to_json(data: Dict, filename: str = 'polymarket_data.json'):
    """Save data to a JSON file"""
    try:
        with open(filename, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        print(f"💾 Data saved to {filename}")
        return True
    except Exception as e:
        print(f"❌ Error saving to file: {e}")
        return False

def main():
    """Main function to fetch and save all Polymarket data"""
    print("=" * 60)
    print("🚀 POLYMARKET DATA SCRAPER")
    print("=" * 60)
    print()
    
    # Fetch all events
    raw_events = fetch_all_events()
    
    if not raw_events:
        print("❌ No events fetched. Exiting.")
        return
    
    print()
    print(f"📊 Processing {len(raw_events)} events...")
    
    # Format all events
    formatted_events = []
    for i, event in enumerate(raw_events, 1):
        formatted_event = format_event(event, i)
        formatted_events.append(formatted_event)
    
    # Calculate statistics
    total_volume = sum(e['volume'] for e in formatted_events)
    total_liquidity = sum(e['liquidity'] for e in formatted_events)
    total_markets = sum(e['market_count'] for e in formatted_events)
    
    # Prepare final data structure
    output_data = {
        'metadata': {
            'fetched_at': datetime.now().isoformat(),
            'total_events': len(formatted_events),
            'total_markets': total_markets,
            'total_volume': total_volume,
            'total_liquidity': total_liquidity,
            'source': 'Polymarket Gamma API'
        },
        'events': formatted_events
    }
    
    print()
    print("=" * 60)
    print("📈 STATISTICS")
    print("=" * 60)
    print(f"Total Events: {len(formatted_events)}")
    print(f"Total Markets: {total_markets}")
    print(f"Total Volume: ${total_volume:,.2f}")
    print(f"Total Liquidity: ${total_liquidity:,.2f}")
    print("=" * 60)
    print()
    
    # Save to JSON file
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    filename = f'polymarket_data_{timestamp}.json'
    
    if save_to_json(output_data, filename):
        print()
        print("✅ Success! All data has been saved.")
        print(f"📁 File: {filename}")
        print(f"📊 Size: {len(formatted_events)} events, {total_markets} markets")
    else:
        print()
        print("❌ Failed to save data.")

if __name__ == '__main__':
    main()