import axios from 'axios';

function parseStockInfo(html) {
  try {
    const codeMatch = html.match(/<h2><span class="inline-block">(\d+)<\/span>/);
    const nameMatch = html.match(/<h2><span class="inline-block">\d+<\/span><span class="fs0">　<\/span>([^<]+)<\/h2>/);
    const marketMatch = html.match(/<span class="market">([^<]+)<\/span>/);
    const timeMatch = html.match(/<time datetime="([^"]+)">([^<]+)<\/time>/);
    const priceMatch = html.match(/<span class="kabuka">([0-9,]+(?:\.[0-9]+)?)円<\/span>/);
    const changeMatch = html.match(/<dt>前日比<\/dt>\s*<dd><span class="(up|down)">([^<]+)<\/span><\/dd>\s*<dd><span class="(?:up|down)">([^<]+)<\/span>/);
    const ptsMatch = html.match(/<div class="kabuka2">([0-9,]+)円<\/div>\s*<div class="kabuka3">([^<]+)<\/div>/);
    const industryMatch = html.match(/<a href="\/themes\/\?industry=[^"]+">([^<]+)<\/a>/);
    const unitMatch = html.match(/<dt>単位<\/dt>\s*<dd>([^<]+)<\/dd>/);
    const perMatch = html.match(/<td>([0-9.]+)<span class="fs9">倍<\/span><\/td>/);
    const pbrMatch = html.match(/<td>([0-9.]+)<span class="fs9">倍<\/span><\/td>[\s\S]*?<td>([0-9.]+)<span class="fs9">倍<\/span><\/td>/);
    const dividendMatch = html.match(/<td>([0-9.]+)<span class="fs9">％<\/span><\/td>/);
    const creditMatch = html.match(/<td>([0-9.]+)<span class="fs9">倍<\/span><\/td>\s*<\/tr>/);
    const marketCapMatch = html.match(/<td colspan="2" class="v_zika2">([0-9,]+)<span>億円<\/span><\/td>/);
    const earningsMatch = html.match(/<time datetime="([^"]+)">([^<]+)<\/time>/);

    if (!codeMatch || !nameMatch || !priceMatch) {
      return null;
    }

    return {
      code: codeMatch[1],
      name: nameMatch[1],
      market: marketMatch ? marketMatch[1] : '',
      price: priceMatch[1],
      change: changeMatch ? changeMatch[2] : '0',
      changePercent: changeMatch ? changeMatch[3] : '0',
      timestamp: timeMatch ? timeMatch[2] : '',
      ptsPrice: ptsMatch ? ptsMatch[1] : undefined,
      ptsTime: ptsMatch ? ptsMatch[2] : undefined,
      industry: industryMatch ? industryMatch[1] : '',
      unit: unitMatch ? unitMatch[1].trim() : '',
      per: perMatch ? perMatch[1] : '',
      pbr: pbrMatch ? pbrMatch[2] : '',
      dividend: dividendMatch ? dividendMatch[1] : '',
      creditRatio: creditMatch ? creditMatch[1] : '',
      marketCap: marketCapMatch ? marketCapMatch[1] : '',
      earningsDate: earningsMatch ? earningsMatch[2] : undefined,
    };
  } catch (error) {
    console.error('Error parsing stock info:', error);
    return null;
  }
}

function parseStockPrices(html) {
  const prices = [];

  try {
    const tableMatch = html.match(/<table class="stock_kabuka_dwm">[\s\S]*?<\/table>/);
    if (!tableMatch) return prices;

    const rowRegex = /<tr>\s*<th scope="row"><time datetime="([^"]+)">([^<]+)<\/time><\/th>\s*<td>([0-9,.]+)<\/td>\s*<td>([0-9,.]+)<\/td>\s*<td>([0-9,.]+)<\/td>\s*<td>([0-9,.]+)<\/td>\s*<td><span class="(up|down)?">([^<]+)<\/span><\/td>\s*<td><span class="(?:up|down)?">([^<]+)<\/span><\/td>\s*<td>([0-9,]+)<\/td>/g;

    let match;
    while ((match = rowRegex.exec(tableMatch[0])) !== null) {
      prices.push({
        date: match[2],
        open: match[3],
        high: match[4],
        low: match[5],
        close: match[6],
        change: match[8],
        changePercent: match[9],
        volume: match[10],
      });
    }

    const todayMatch = html.match(/<table class="stock_kabuka0">[\s\S]*?<tr>\s*<th scope="row"><time datetime="([^"]+)">([^<]+)<\/time><\/th>\s*<td>([0-9,.]+)<\/td>\s*<td>([0-9,.]+)<\/td>\s*<td>([0-9,.]+)<\/td>\s*<td>([0-9,.]+)<\/td>\s*<td><span class="(up|down)?">([^<]+)<\/span><\/td>\s*<td><span class="(?:up|down)?">([^<]+)<\/span><\/td>\s*<td>([0-9,]+)<\/td>/);

    if (todayMatch) {
      prices.unshift({
        date: todayMatch[2],
        open: todayMatch[3],
        high: todayMatch[4],
        low: todayMatch[5],
        close: todayMatch[6],
        change: todayMatch[8],
        changePercent: todayMatch[9],
        volume: todayMatch[10],
      });
    }
  } catch (error) {
    console.error('Error parsing stock prices:', error);
  }

  return prices;
}

async function testStockFetch() {
  try {
    const code = '7203'; // 丰田股票代码
    const stockUrl = `https://kabutan.jp/stock/kabuka?code=${code}`;

    console.log('='.repeat(60));
    console.log('开始测试股票数据获取');
    console.log('='.repeat(60));
    console.log('股票代码:', code);
    console.log('请求 URL:', stockUrl);
    console.log('');

    // 添加随机延迟避免被识别为机器人
    const delay = Math.random() * 1000 + 500;
    console.log(`等待 ${Math.round(delay)}ms...`);
    await new Promise(resolve => setTimeout(resolve, delay));

    console.log('发送请求...');
    const response = await axios.get(stockUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate, br',
        'Referer': 'https://kabutan.jp/',
        'Cache-Control': 'max-age=0',
        'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
      },
      decompress: true,
      timeout: 15000,
      maxRedirects: 5,
      validateStatus: function (status) {
        return status >= 200 && status < 300;
      }
    });

    console.log('');
    console.log('✅ 请求成功');
    console.log('响应状态:', response.status);
    console.log('响应头:', JSON.stringify(response.headers, null, 2));
    console.log('');

    const html = response.data;
    console.log('HTML 长度:', html.length);
    console.log('');

    console.log('-'.repeat(60));
    console.log('解析股票信息...');
    console.log('-'.repeat(60));
    const stockInfo = parseStockInfo(html);

    if (stockInfo) {
      console.log('✅ 股票信息解析成功');
      console.log(JSON.stringify(stockInfo, null, 2));
    } else {
      console.log('❌ 股票信息解析失败');
    }
    console.log('');

    console.log('-'.repeat(60));
    console.log('解析价格数据...');
    console.log('-'.repeat(60));
    const stockPrices = parseStockPrices(html);

    console.log(`✅ 获取到 ${stockPrices.length} 条价格记录`);
    if (stockPrices.length > 0) {
      console.log('最新 3 条记录:');
      console.log(JSON.stringify(stockPrices.slice(0, 3), null, 2));
    }
    console.log('');

    console.log('='.repeat(60));
    console.log('测试完成');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('');
    console.error('❌ 测试失败');
    console.error('错误类型:', error.name);
    console.error('错误消息:', error.message);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应头:', JSON.stringify(error.response.headers, null, 2));
    }
  }
}

// 运行测试
testStockFetch();
