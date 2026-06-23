import asyncio
import re
import json
from playwright.async_api import async_playwright


class BattleNetCrawler:
    def __init__(self, options=None):
        options = options or {}
        self.base_url = options.get("base_url", "https://shop.battlenet.com.cn")
        self.locale = options.get("locale", "zh-cn")
        self.category = options.get("category", "world-of-warcraft")
        self.executable_path = options.get(
            "executable_path",
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        )

        self.default_cookies = [
            {
                "name": "deviceTrackingId",
                "value": "0e074208-3574-4015-a66b-97b8f7934e8d",
                "url": "https://shop.battlenet.com.cn",
            },
            {
                "name": "web.id",
                "value": "CN-821c04c0-1eb2-4345-b7c0-f30ebff73abc",
                "url": "https://shop.battlenet.com.cn",
            },
            {
                "name": "autoLoginChecked",
                "value": "1",
                "url": "https://shop.battlenet.com.cn",
            },
            {
                "name": "loginChecked",
                "value": "1",
                "url": "https://shop.battlenet.com.cn",
            },
            {
                "name": "XSRF-TOKEN",
                "value": "62788a29-d1ae-4ce0-855e-986d8fbf246b",
                "url": "https://shop.battlenet.com.cn",
            },
            {
                "name": "sessionTrackingId",
                "value": "0181c90a-604e-44b8-8777-a5898bfb0fa5",
                "url": "https://shop.battlenet.com.cn",
            },
            {"name": "loc", "value": "zh-cn", "url": "https://shop.battlenet.com.cn"},
            {
                "name": "access_token",
                "value": "N2E1NzllMzYtM2ViNy00MGUwLWI5NjAtMGMzMDk2YmE5NmYy",
                "url": "https://shop.battlenet.com.cn",
            },
        ]

        self.browser = None
        self.page = None

    @staticmethod
    def clean_text(text):
        if not text:
            return ""
        return re.sub(r"[\u200b-\u200f\u2028-\u202f\ufeff]", "", text).strip()

    @staticmethod
    def get_category_from_url(url):
        if not url:
            return "unknown"
        if "game-time" in url:
            return "games"
        if "game-upgrades" in url:
            return "game-upgrades"
        if "bundles" in url:
            return "bundles"
        housing_keywords = [
            "housing",
            "decor",
            "doormat",
            "gazebo",
            "chair",
            "wreath",
            "light",
            "shelf",
            "tree",
            "window",
            "egg",
            "sconce",
            "basin",
            "fountain",
            "statue",
            "trellis",
            "plushie",
        ]
        if any(kw in url for kw in housing_keywords):
            return "housing"
        if "hearthsteel" in url:
            return "hearthsteel"
        if "mount" in url:
            return "mounts"
        if "pet" in url:
            return "pets"
        if "toy" in url:
            return "toys"
        if "transmog" in url:
            return "transmogs"
        if "service" in url:
            return "game-services"
        if "token" in url:
            return "tokens"
        return "other"

    async def launch(self):
        playwright = await async_playwright().start()
        self.browser = await playwright.chromium.launch(
            headless=True,
            executable_path=self.executable_path,
            args=["--no-sandbox", "--disable-setuid-sandbox"],
        )
        self.page = await self.browser.new_page()
        return self

    async def set_cookies(self, cookies=None):
        cookies = cookies or self.default_cookies
        await self.page.context.add_cookies(cookies)

    async def set_headers(self, headers=None):
        default_headers = {
            "accept-language": "zh-CN,zh;q=0.9",
            "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
        }
        if headers:
            default_headers.update(headers)
        # Set headers via route interception
        await self.page.set_extra_http_headers(default_headers)

    async def fetch(self, url=None, options=None):
        options = options or {}
        wait_until = options.get("wait_until", "networkidle")
        timeout = options.get("timeout", 60000)
        wait_time = options.get("wait_time", 8000)

        if url and url.startswith("http"):
            full_url = url
        else:
            full_url = f"{self.base_url}/{self.locale}/family/{self.category}"

        await self.page.goto(full_url, wait_until=wait_until, timeout=timeout)
        await asyncio.sleep(wait_time / 1000)
        return self.page

    async def extract_products(self):
        products = await self.page.evaluate("""() => {
            const results = [];
            const cards = document.querySelectorAll('storefront-browsing-card');
            
            cards.forEach((card, index) => {
                try {
                    const link = card.querySelector('a');
                    const heading = card.querySelector('[slot="heading"]');
                    const subheading = card.querySelector('[slot="subheading"]');
                    const callout = card.querySelector('[slot="callout"]');
                    
                    let title = '';
                    let url = '';
                    let productId = '';
                    let price = '';
                    
                    if (link) {
                        url = link.getAttribute('href') || '';
                        const pMatch = url.match(/p=(\\d+)/);
                        if (pMatch) productId = pMatch[1];
                    }
                    
                    if (heading) title = heading.textContent.trim();
                    const description = subheading ? subheading.textContent.trim() : '';
                    if (callout) price = callout.textContent.trim();
                    
                    if (title || url) {
                        results.push({
                            productId: productId || 'product_' + index,
                            title: title,
                            name: title,
                            description: description,
                            price: price,
                            url: url
                        });
                    }
                } catch (e) {
                    console.error('Error parsing card:', e);
                }
            });
            
            return results;
        }""")

        return [
            {
                "productId": BattleNetCrawler.clean_text(p["productId"])
                if isinstance(p["productId"], str)
                else p["productId"],
                "title": BattleNetCrawler.clean_text(p["title"]),
                "name": BattleNetCrawler.clean_text(p["name"]),
                "description": BattleNetCrawler.clean_text(p["description"]),
                "price": BattleNetCrawler.clean_text(p["price"]),
                "categoryId": BattleNetCrawler.get_category_from_url(p["url"]),
                "url": p["url"],
            }
            for p in products
        ]

    async def crawl(self, options=None):
        options = options or {}
        await self.launch()
        await self.set_cookies(options.get("cookies"))
        await self.set_headers(options.get("headers"))
        await self.fetch(options.get("url"), options)

        products = await self.extract_products()

        await self.close()

        return {
            "total": len(products),
            "products": products,
            "category": self.category,
            "locale": self.locale,
        }

    async def close(self):
        if self.browser:
            await self.browser.close()


async def main():
    crawler = BattleNetCrawler({"locale": "zh-cn", "category": "world-of-warcraft"})

    result = await crawler.crawl()

    print(f"Found {result['total']} products")
    print(json.dumps(result, indent=2, ensure_ascii=False))

    with open("crawl_result.json", "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    asyncio.run(main())
