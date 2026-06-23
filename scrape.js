const puppeteer = require('puppeteer');
const fs = require('fs');

function cleanText(text) {
  if (!text) return '';
  return text.replace(/[\u200b-\u200f\u2028-\u202f\ufeff]/g, '').trim();
}

function getCategoryFromUrl(url) {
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

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  
  const page = await browser.newPage();
  
  await page.setCookie(
    { name: 'deviceTrackingId', value: '0e074208-3574-4015-a66b-97b8f7934e8d', domain: '.battlenet.com.cn' },
    { name: 'web.id', value: 'CN-821c04c0-1eb2-4345-b7c0-f30ebff73abc', domain: '.battlenet.com.cn' },
    { name: 'autoLoginChecked', value: '1', domain: '.battlenet.com.cn' },
    { name: 'loginChecked', value: '1', domain: '.battlenet.com.cn' },
    { name: 'XSRF-TOKEN', value: '62788a29-d1ae-4ce0-855e-986d8fbf246b', domain: '.battlenet.com.cn' },
    { name: 'sessionTrackingId', value: '0181c90a-604e-44b8-8777-a5898bfb0fa5', domain: '.battlenet.com.cn' },
    { name: 'loc', value: 'zh-cn', domain: '.battlenet.com.cn' },
    { name: 'access_token', value: 'N2E1NzllMzYtM2ViNy00MGUwLWI5NjAtMGMzMDk2YmE5NmYy', domain: '.battlenet.com.cn' }
  );
  
  await page.setExtraHTTPHeaders({
    'accept-language': 'zh-CN,zh;q=0.9',
    'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36'
  });
  
  try {
    await page.goto('https://shop.battlenet.com.cn/zh-cn/family/world-of-warcraft', {
      waitUntil: 'networkidle2',
      timeout: 60000
    });
    
    await new Promise(resolve => setTimeout(resolve, 8000));
    
    const categoryMap = {
      'games': 'games',
      'game-upgrades': 'game-upgrades',
      'bundles': 'bundles',
      'housing': 'housing',
      'hearthsteel': 'hearthsteel',
      'mounts': 'mounts',
      'pets': 'pets',
      'toys': 'toys',
      'transmogs': 'transmogs',
      'game-services': 'game-services',
      'tokens': 'tokens'
    };
    
    const products = await page.evaluate(() => {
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
            if (pMatch) {
              productId = pMatch[1];
            }
          }
          
          if (heading) {
            title = heading.textContent.trim();
          }
          
          const description = subheading ? subheading.textContent.trim() : '';
          if (callout) {
            price = callout.textContent.trim();
          }
          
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
    
    const cleanedProducts = products.map(p => {
      const categoryId = getCategoryFromUrl(p.url);
      return {
        productId: p.productId,
        title: cleanText(p.title),
        name: cleanText(p.name),
        description: cleanText(p.description),
        price: cleanText(p.price),
        categoryId: categoryId,
        url: p.url
      };
    });
    
    console.log('Found products:', cleanedProducts.length);
    
    const output = {
      total: cleanedProducts.length,
      products: cleanedProducts
    };
    
    fs.writeFileSync('wow_products.json', JSON.stringify(output, null, 2));
    console.log('Saved to wow_products.json');
    
    console.log('\nCategory distribution:');
    const categories = {};
    cleanedProducts.forEach(p => {
      categories[p.categoryId] = (categories[p.categoryId] || 0) + 1;
    });
    console.log(categories);
    
  } catch (error) {
    console.error('Error:', error.message);
  }
  
  await browser.close();
})();
