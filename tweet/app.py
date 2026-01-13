from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, StaleElementReferenceException
from selenium.webdriver.common.keys import Keys
import json, time, os
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from concurrent.futures import ThreadPoolExecutor, as_completed
from functools import wraps

def retry_on_failure(max_attempts=3, delay=2):
    """Decorator to retry failed operations"""
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(max_attempts):
                try:
                    return func(*args, **kwargs)
                except Exception as e:
                    if attempt == max_attempts - 1:
                        raise
                    print(f"  ⚠️ Attempt {attempt + 1} failed: {e}. Retrying...")
                    time.sleep(delay)
            return None
        return wrapper
    return decorator

class TwitterScraper:
    def __init__(self, cookies_path="cookies.json", headless=False):
        """Initialize persistent browser session."""
        self.cookies_path = cookies_path
        self.driver = None
        self.cookies_loaded = False
        self._init_driver(headless)
    
    def _init_driver(self, headless):
        """Create Firefox driver with optimizations."""
        options = Options()
        if headless:
            options.add_argument("--headless")
        options.add_argument("--width=1280")
        options.add_argument("--height=800")
        
        # Speed optimizations (but not too aggressive)
        options.set_preference("permissions.default.image", 2)
        options.set_preference('dom.ipc.plugins.enabled.libflashplayer.so', False)
        options.page_load_strategy = 'normal'  # Changed from 'eager' to 'normal' for better stability
        options.set_preference("dom.webnotifications.enabled", False)
        
        # Stealth preferences
        options.set_preference("dom.webdriver.enabled", False)
        options.set_preference('useAutomationExtension', False)
        
        service = Service()
        self.driver = webdriver.Firefox(service=service, options=options)
        
        # More generous timeouts for reliability
        self.driver.set_page_load_timeout(90)  # Increased from 45
        self.driver.implicitly_wait(0)
        
        print("✅ Firefox initialized with optimizations")
    
    def _wait_for_element(self, driver, by, value, timeout=20, condition="presence"):
        """Robust element waiting with multiple condition types"""
        wait = WebDriverWait(driver, timeout)
        conditions = {
            "presence": EC.presence_of_element_located,
            "visible": EC.visibility_of_element_located,
            "clickable": EC.element_to_be_clickable,
            "all_presence": EC.presence_of_all_elements_located
        }
        
        try:
            if condition == "all_presence":
                return wait.until(conditions[condition]((by, value)))
            return wait.until(conditions.get(condition, EC.presence_of_element_located)((by, value)))
        except TimeoutException:
            return None
    
    def _load_cookies(self):
        """Load cookies with verification and retry logic."""
        if self.cookies_loaded:
            return
        
        if not os.path.exists(self.cookies_path):
            print(f"⚠️ {self.cookies_path} not found. Continuing without cookies.")
            return
        
        try:
            with open(self.cookies_path, "r") as f:
                cookies = json.load(f)
            
            print("🍪 Loading cookies...")
            
            # Retry loading with exponential backoff
            max_attempts = 3
            for attempt in range(max_attempts):
                try:
                    self.driver.get("https://twitter.com")
                    break
                except TimeoutException:
                    if attempt < max_attempts - 1:
                        wait_time = (attempt + 1) * 10
                        print(f"  ⚠️ Timeout on attempt {attempt + 1}, retrying in {wait_time}s...")
                        time.sleep(wait_time)
                    else:
                        print("  ❌ Failed to load Twitter after multiple attempts")
                        return
            
            time.sleep(3)
            
            for cookie in cookies:
                cookie.pop("sameSite", None)
                try:
                    self.driver.add_cookie(cookie)
                except:
                    pass
            
            self.driver.refresh()
            time.sleep(4)
            
            # Verify login
            if self._wait_for_element(self.driver, By.TAG_NAME, "article", timeout=15):
                page_text = self.driver.page_source.lower()
                if "log in" not in page_text and "sign in" not in page_text:
                    self.cookies_loaded = True
                    print("✅ Cookies loaded - Logged in!")
                    return
            
            print("⚠️ Login verification unclear")
                
        except Exception as e:
            print(f"⚠️ Failed to load cookies: {e}")
    
    def search_ucl_tweets(self, max_tweets=None, debug=False):
        """Search for UEFA Champions League related tweets from today using direct URL method.
        
        Args:
            max_tweets: Maximum number of tweets to collect. None = collect all tweets from today
            debug: Enable debug output
        """
        if not self.driver:
            return {"error": "Browser not initialized"}
        
        # Load cookies
        if not self.cookies_loaded:
            self._load_cookies()
        
        # Build the COMPLETE search query as specified
        search_query = ('("UEFA Champions League winner" OR "Champions League winner" OR "UCL winner" '
                       'OR "UCL title" OR "Champions League title" OR "UEFA Champions League title" '
                       'OR "UCL champions" OR "Champions League champions" OR "UCL 2024" OR "UCL 2025" '
                       'OR "UCL 2026" OR "CL winner" OR "CL title" OR "CL champions" OR #UCL '
                       'OR #ChampionsLeague OR #UCLfinal OR "UCL race" OR "Champions League race" '
                       'OR "CL race") lang:en -filter:retweets')
        
        # Get today's date for filtering (with timezone awareness)
        from datetime import timezone
        today = datetime.now(timezone.utc)
        today_start = today.replace(hour=0, minute=0, second=0, microsecond=0)
        
        print(f"🔍 Searching for UCL tweets from today ({today_start.strftime('%Y-%m-%d')})...")
        if max_tweets:
            print(f"📊 Max tweets limit: {max_tweets}")
        else:
            print(f"📊 Collecting ALL tweets from today (no limit)")
        
        # METHOD 1: Direct URL navigation to search results (more reliable)
        encoded_query = quote(search_query)
        search_url = f"https://twitter.com/search?q={encoded_query}&src=typed_query&f=live"
        
        print(f"📍 Navigating directly to search URL...")
        print(f"   Query: {search_query[:100]}...")
        
        # Retry navigation with timeout handling
        max_nav_attempts = 3
        for attempt in range(max_nav_attempts):
            try:
                self.driver.get(search_url)
                print(f"✅ Navigation successful")
                break
            except TimeoutException:
                if attempt < max_nav_attempts - 1:
                    wait_time = (attempt + 1) * 10
                    print(f"  ⚠️ Navigation timeout on attempt {attempt + 1}, retrying in {wait_time}s...")
                    time.sleep(wait_time)
                    # Try to stop the page load
                    try:
                        self.driver.execute_script("window.stop();")
                    except:
                        pass
                else:
                    return {"error": f"Navigation timed out after {max_nav_attempts} attempts. Check your internet connection."}
        
        time.sleep(5)
        
        # Check if we're on the search results page
        current_url = self.driver.current_url
        if "search" not in current_url:
            print(f"⚠️ Not on search page. Current URL: {current_url}")
            
            # Try METHOD 2: Use search box as fallback
            print("🔄 Trying search box method...")
            self.driver.get("https://twitter.com/explore")
            time.sleep(4)
            
            search_selectors = [
                'input[data-testid="SearchBox_Search_Input"]',
                'input[aria-label*="Search"]',
                'input[placeholder*="Search"]',
                'input[type="text"]'
            ]
            
            search_box = None
            for selector in search_selectors:
                try:
                    search_box = self._wait_for_element(
                        self.driver, 
                        By.CSS_SELECTOR, 
                        selector,
                        timeout=5,
                        condition="visible"
                    )
                    if search_box:
                        print(f"✅ Found search box with selector: {selector}")
                        break
                except:
                    continue
            
            if not search_box:
                # Try one more approach: click anywhere and use keyboard shortcut
                try:
                    print("🔄 Trying keyboard shortcut method (Ctrl+K)...")
                    from selenium.webdriver.common.action_chains import ActionChains
                    ActionChains(self.driver).key_down(Keys.CONTROL).send_keys('k').key_up(Keys.CONTROL).perform()
                    time.sleep(2)
                    search_box = self.driver.switch_to.active_element
                except:
                    pass
            
            if not search_box:
                return {"error": "Could not access search functionality. Please check if you're logged in."}
            
            print(f"📝 Entering search query...")
            search_box.clear()
            time.sleep(0.5)
            search_box.send_keys(search_query)
            time.sleep(1)
            search_box.send_keys(Keys.RETURN)
            time.sleep(5)
        
        # Wait for results to load
        articles = self._wait_for_element(
            self.driver, 
            By.TAG_NAME, 
            "article", 
            timeout=20, 
            condition="all_presence"
        )
        
        if not articles:
            # Try scrolling first
            print("⚠️ No articles found initially, trying to scroll...")
            self.driver.execute_script("window.scrollTo(0, 500);")
            time.sleep(3)
            articles = self._wait_for_element(
                self.driver, 
                By.TAG_NAME, 
                "article", 
                timeout=10, 
                condition="all_presence"
            )
        
        if not articles:
            # Save page source for debugging
            if debug:
                with open("debug_page.html", "w", encoding="utf-8") as f:
                    f.write(self.driver.page_source)
                print("💾 Saved page source to debug_page.html")
            return {"error": "No search results found (no articles on page)"}
        
        print(f"✅ Found articles, starting to collect tweets...")
        if max_tweets:
            print(f"📜 Scrolling to collect up to {max_tweets} tweets...")
        else:
            print(f"📜 Scrolling to collect ALL tweets from today...")
        
        tweets_data = []
        seen_urls = set()
        scroll_pause = 2.5
        max_scrolls = 200  # Increased for unlimited collection
        consecutive_no_new = 0
        max_consecutive_no_new = 8  # Increased tolerance for finding more tweets
        
        for scroll in range(max_scrolls):
            if max_tweets and len(tweets_data) >= max_tweets:
                print(f"✅ Reached max tweets limit ({max_tweets})")
                break
            
            # Get all articles
            found_new = False
            try:
                articles = self.driver.find_elements(By.TAG_NAME, "article")
                
                for article in articles:
                    if max_tweets and len(tweets_data) >= max_tweets:
                        break
                    
                    try:
                        # Extract tweet URL
                        link_el = article.find_element(By.CSS_SELECTOR, "a[href*='/status/']")
                        tweet_url = link_el.get_attribute("href")
                        
                        if tweet_url in seen_urls:
                            continue
                        
                        # Extract timestamp
                        time_el = article.find_element(By.TAG_NAME, "time")
                        tweet_time_str = time_el.get_attribute("datetime")
                        tweet_time = datetime.fromisoformat(tweet_time_str.replace('Z', '+00:00'))
                        
                        # Filter: only tweets from today
                        if tweet_time < today_start:
                            if debug:
                                print(f"  ⏭️ Skipping old tweet from {tweet_time.strftime('%Y-%m-%d %H:%M')}")
                            continue
                        
                        # Extract tweet text
                        text = article.text.strip()
                        divs = article.find_elements(By.CSS_SELECTOR, "div[lang]")
                        tweet_text = divs[0].text.strip() if divs else text.split("\n")[0]
                        
                        if not tweet_text or len(tweet_text) < 10:
                            continue
                        
                        # Extract username
                        username = "Unknown"
                        try:
                            username_el = article.find_element(By.CSS_SELECTOR, "a[href^='/'][role='link']")
                            username_href = username_el.get_attribute("href")
                            username = username_href.split('/')[-1] if username_href else "Unknown"
                        except:
                            pass
                        
                        # Extract engagement metrics
                        engagement = {"replies": 0, "retweets": 0, "likes": 0}
                        try:
                            buttons = article.find_elements(By.CSS_SELECTOR, "button[data-testid]")
                            for btn in buttons:
                                test_id = btn.get_attribute("data-testid")
                                aria_label = btn.get_attribute("aria-label") or ""
                                
                                if "reply" in test_id.lower():
                                    num = ''.join(filter(str.isdigit, aria_label))
                                    engagement["replies"] = int(num) if num else 0
                                elif "retweet" in test_id.lower():
                                    num = ''.join(filter(str.isdigit, aria_label))
                                    engagement["retweets"] = int(num) if num else 0
                                elif "like" in test_id.lower():
                                    num = ''.join(filter(str.isdigit, aria_label))
                                    engagement["likes"] = int(num) if num else 0
                        except:
                            pass
                        
                        seen_urls.add(tweet_url)
                        found_new = True
                        
                        tweets_data.append({
                            "username": username,
                            "tweet": tweet_text,
                            "url": tweet_url,
                            "timestamp": tweet_time_str,
                            "time_formatted": tweet_time.strftime('%Y-%m-%d %H:%M:%S'),
                            "engagement": engagement
                        })
                        
                        if len(tweets_data) % 25 == 0:
                            print(f"  📊 Collected {len(tweets_data)} tweets...")
                        
                    except StaleElementReferenceException:
                        continue
                    except Exception as e:
                        if debug:
                            print(f"  ⚠️ Error parsing article: {e}")
                        continue
                
            except Exception as e:
                if debug:
                    print(f"  ⚠️ Error during scroll {scroll}: {e}")
            
            # Early exit logic
            if not found_new:
                consecutive_no_new += 1
                if consecutive_no_new >= max_consecutive_no_new:
                    print(f"  🛑 No new tweets after {consecutive_no_new} scrolls, stopping...")
                    break
            else:
                consecutive_no_new = 0
            
            # Scroll down
            self.driver.execute_script("window.scrollTo(0, document.body.scrollHeight);")
            time.sleep(scroll_pause)
            
            # Occasionally scroll back up slightly (more human-like)
            if scroll % 5 == 4:
                self.driver.execute_script("window.scrollTo(0, document.body.scrollHeight - 800);")
                time.sleep(0.5)
        
        print(f"\n✅ Collected {len(tweets_data)} tweets from today!")
        
        return {
            "search_query": search_query,
            "date_filter": today_start.strftime('%Y-%m-%d'),
            "total_tweets": len(tweets_data),
            "tweets": tweets_data
        }
    
    def close(self):
        """Close the browser."""
        if self.driver:
            try:
                self.driver.quit()
                print("🔴 Browser closed")
            except:
                pass
            finally:
                self.driver = None
                self.cookies_loaded = False


# Usage Example
if __name__ == "__main__":
    import time as timer
    start_time = timer.time()
    
    scraper = TwitterScraper(headless=True)
    
    try:
        print("\n" + "="*60)
        print("🔍 SEARCHING FOR UEFA CHAMPIONS LEAGUE TWEETS")
        print("="*60)
        
        result = scraper.search_ucl_tweets(max_tweets=None, debug=True)  # None = collect all
        
        elapsed = timer.time() - start_time
        
        print("\n" + "="*60)
        print(f"📊 FINAL SUMMARY")
        print("="*60)
        print(f"⏱️  Total Time: {elapsed:.1f} seconds")
        print(f"Search Query: {result.get('search_query', 'N/A')}")
        print(f"Date Filter: {result.get('date_filter', 'N/A')}")
        print(f"Total Tweets Found: {result.get('total_tweets', 0)}")
        
        if 'tweets' in result and result['tweets']:
            print(f"\n📈 Top 5 Most Engaging Tweets:")
            sorted_tweets = sorted(
                result['tweets'], 
                key=lambda x: x['engagement']['likes'] + x['engagement']['retweets'], 
                reverse=True
            )[:5]
            
            for i, tweet in enumerate(sorted_tweets, 1):
                print(f"\n{i}. @{tweet['username']}")
                print(f"   {tweet['tweet'][:100]}...")
                print(f"   👍 {tweet['engagement']['likes']} | 🔄 {tweet['engagement']['retweets']} | 💬 {tweet['engagement']['replies']}")
                print(f"   {tweet['url']}")
        elif 'error' in result:
            print(f"\n❌ Error: {result['error']}")
        
        # Save to file
        filename = f"ucl_tweets_{datetime.now().strftime('%Y%m%d')}.json"
        with open(filename, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)
        print(f"\n💾 Saved to {filename}")
        
    finally:
        scraper.close()