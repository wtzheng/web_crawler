const puppeteer = require('puppeteer');

class BattleNetCrawler {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || 'https://shop.battlenet.com.cn';
    this.locale = options.locale || 'zh-cn';
    this.category = options.category || 'world-of-warcraft';
    this.executablePath = options.executablePath || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    
    this.defaultCookies = [
      { name: 'deviceTrackingId', value: '0e074208-3574-4015-a66b-97b8f7934e8d', domain: '.battlenet.com.cn' },
      { name: 'web.id', value: 'CN-821c04c0-1eb2-4345-b7c0-f30ebff73abc', domain: '.battlenet.com.cn' },
      { name: 'autoLoginChecked', value: '1', domain: '.battlenet.com.cn' },
      { name: 'loginChecked', value: '1', domain: '.battlenet.com.cn' },
      { name: 'XSRF-TOKEN', value: '62788a29-d1ae-4ce0-855e-986d8fbf246b', domain: '.battlenet.com.cn' },
      { name: 'sessionTrackingId', value: '0181c90a-604e-44b8-8777-a5898bfb0fa5', domain: '.battlenet.com.cn' },
      { name: 'loc', value: 'zh-cn', domain: '.battlenet.com.cn' },
      { name: 'access_token', value: 'N2E1NzllMzYtM2ViNy00MGUwLWI5NjAtMGMzMDk2YmE5NmYy', domain: '.battlenet.com.cn' }
    ];
  }

  static cleanText(text) {
    if (!text) return '';
    return text.replace(/[\u200b-\u200f\u2028-\u202f\ufeff]/g, '').trim();
  }

  static getCategoryFromUrl(url) {
    if (!url) return 'unknown';
    if (url.includes('game-time')) return 'games';
    if (url.includes('game-upgrades')) return 'game-upgrades';
    if (url.includes('bundles')) return 'bundles';
    if (url.includes('housing') || url.includes('decor') || url.includes('doormat') || url.includes('gazebo') || url.includes('chair') || url.includes('wreath') || url.includes('light') || url.includes('shelf') || url.includes('tree') || url.includes('window') || url.includes('egg') || url.includes('sconce') || url.includes('basin') || url.includes('fountain') || url.includes('statue') || url.includes('trellis') || url.includes('plushie')) return 'housing';
    if (url.includes('hearthsteel')) return 'hearthsteel';
    if (url.includes('mount')) return 'mounts';
    if (url.includes('pet')) return 'pets';
    if (url.includes('toy')) return 'toys';
    if (url.includes('transmog')) return 'transmogs';
    if (url.includes('service')) return 'game-services';
    if (url.includes('token')) return 'tokens';
    return 'other';
  }

  async launch() {
    this.browser = await puppeteer.launch({
      headless: true,
      executablePath: this.executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    this.page = await this.browser.newPage();
    return this;
  }

  async setCookies(cookies = this.defaultCookies) {
    await this.page.setCookie(...cookies);
  }

  async setHeaders(headers = {}) {
    const defaultHeaders = {
      'accept-language': 'zh-CN,zh;q=0.9',
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36'
    };
    await this.page.setExtraHTTPHeaders({ ...defaultHeaders, ...headers });
  }

  async fetch(url, options = {}) {
    const {
      waitUntil = 'networkidle2',
      timeout = 60000,
      waitTime = 8000
    } = options;

    const fullUrl = (url && url.startsWith('http')) ? url : `${this.baseUrl}/${this.locale}/family/${this.category}`;
    
    await this.page.goto(fullUrl, { waitUntil, timeout });
    await new Promise(resolve => setTimeout(resolve, waitTime));
    
    return this.page;
  }

  async extractProducts() {
    const products = await this.page.evaluate(() => {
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
            const pMatch = url.match(/p=(\d+)/);
            if (pMatch) productId = pMatch[1];
          }
          
          if (heading) title = heading.textContent.trim();
          const description = subheading ? subheading.textContent.trim() : '';
          if (callout) price = callout.textContent.trim();
          
          if (title || url) {
            results.push({
              productId: productId || `product_${index}`,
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
    });

    return products.map(p => ({
      productId: p.productId,
      title: BattleNetCrawler.cleanText(p.title),
      name: BattleNetCrawler.cleanText(p.name),
      description: BattleNetCrawler.cleanText(p.description),
      price: BattleNetCrawler.cleanText(p.price),
      categoryId: BattleNetCrawler.getCategoryFromUrl(p.url),
      url: p.url
    }));
  }

  async crawl(options = {}) {
    await this.launch();
    await this.setCookies(options.cookies);
    await this.setHeaders(options.headers);
    await this.fetch(options.url, options);
    
    const products = await this.extractProducts();
    
    await this.close();
    
    return {
      total: products.length,
      products,
      category: this.category,
      locale: this.locale
    };
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

async function main() {
  let crawler;
  try {
    crawler = new BattleNetCrawler({
      locale: 'zh-cn',
      category: 'world-of-warcraft'
    });

    const result = await crawler.crawl();
    
    console.log(`Found ${result.total} products`);
    console.log(JSON.stringify(result, null, 2));

    const fs = require('fs');
    fs.writeFileSync('crawl_result.json', JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Crawl error:', error);
    if (crawler) await crawler.close();
  }
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = BattleNetCrawler;
