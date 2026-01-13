import requests
import json
import sys

def fetch_polymarket_markets():
    """
    Fetch all available markets from Polymarket API
    """
    base_url = "https://gamma-api.polymarket.com/events"
    all_markets = []
    offset = 0
    limit = 100
    
    while True:
        params = {
            'order': 'id',
            'ascending': 'false',
            'closed': 'false',
            'limit': limit,
            'offset': offset
        }
        
        try:
            response = requests.get(base_url, params=params, timeout=30)
            response.raise_for_status()
            events = response.json()
            
            if not events:
                break
            
            # Extract markets from events
            for event in events:
                if 'markets' in event:
                    for market in event['markets']:
                        market_info = {
                            'event_title': event.get('title', 'N/A'),
                            'market_question': market.get('question', 'N/A'),
                            'market_id': str(market.get('id', 'N/A')),
                            'slug': event.get('slug', 'N/A'),
                            'active': market.get('active', False),
                            'volume': float(market.get('volume', 0)),
                            'liquidity': str(market.get('liquidity', '0'))
                        }
                        all_markets.append(market_info)
            
            if len(events) < limit:
                break
                
            offset += limit
            
        except requests.exceptions.RequestException as e:
            print(f"Error: {e}", file=sys.stderr)
            break
    
    return all_markets

def main():
    markets = fetch_polymarket_markets()
    print(json.dumps(markets, indent=2))

if __name__ == "__main__":
    main()