import express from 'express';
import axios from 'axios';

const router = express.Router();

// --- Yahoo Finance v8 Chart API (Primary Source) ---

function formatNumber(num) {
  if (num == null) return '';
  return num.toLocaleString('ja-JP');
}

function formatChange(num) {
  if (num == null) return '0';
  const sign = num > 0 ? '+' : '';
  return sign + num.toLocaleString('ja-JP', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function formatChangePercent(num) {
  if (num == null) return '0%';
  const sign = num > 0 ? '+' : '';
  return sign + num.toFixed(2) + '%';
}

function formatDateFromTimestamp(ts) {
  const date = new Date(ts * 1000);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

async function fetchFromYahooFinance(code) {
  const symbol = `${code}.T`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1mo&interval=1d&includePrePost=false`;

  const response = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/json',
    },
    timeout: 15000,
    validateStatus: (status) => status >= 200 && status < 300,
  });

  const result = response.data?.chart?.result?.[0];
  if (!result) throw new Error('No data returned from Yahoo Finance');

  const meta = result.meta;
  const timestamps = result.timestamp || [];
  const quotes = result.indicators?.quote?.[0];
  if (!quotes) throw new Error('No quote data from Yahoo Finance');

  // Calculate previous close change
  const prevClose = meta.chartPreviousClose || meta.regularMarketPrice;
  const currentPrice = meta.regularMarketPrice;
  const priceChange = currentPrice - prevClose;
  const changePercent = prevClose ? (priceChange / prevClose) * 100 : 0;

  const stockInfo = {
    code: code,
    name: meta.longName || meta.shortName || code,
    market: meta.fullExchangeName || 'Tokyo',
    price: formatNumber(currentPrice),
    change: formatChange(priceChange),
    changePercent: formatChangePercent(changePercent),
    timestamp: new Date(meta.regularMarketTime * 1000).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }),
    ptsPrice: formatNumber(meta.regularMarketDayHigh),
    ptsTime: undefined,
    industry: '',
    unit: '株',
    per: '',
    pbr: '',
    dividend: '',
    creditRatio: '',
    marketCap: '',
    earningsDate: undefined,
  };

  const prices = [];
  const closes = quotes.close || [];
  for (let i = 0; i < timestamps.length; i++) {
    if (closes[i] == null) continue;
    const prevCloseVal = i > 0 ? closes[i - 1] : null;
    const dayChange = prevCloseVal != null ? closes[i] - prevCloseVal : 0;
    const dayChangePct = prevCloseVal != null && prevCloseVal !== 0
      ? (dayChange / prevCloseVal) * 100
      : 0;

    prices.push({
      date: formatDateFromTimestamp(timestamps[i]),
      open: formatNumber(quotes.open?.[i]),
      high: formatNumber(quotes.high?.[i]),
      low: formatNumber(quotes.low?.[i]),
      close: formatNumber(closes[i]),
      change: formatChange(dayChange),
      changePercent: formatChangePercent(dayChangePct),
      volume: formatNumber(quotes.volume?.[i]),
    });
  }

  // Most recent first
  prices.reverse();

  const enrichedPrices = prices.map(price => ({
    ...price,
    per: stockInfo.per,
    pbr: stockInfo.pbr,
    dividend: stockInfo.dividend,
    code: stockInfo.code,
  }));

  return { info: stockInfo, prices: enrichedPrices };
}

// --- kabutan.jp HTML Scraping (Fallback) ---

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

async function fetchFromKabutan(code) {
  const stockUrl = `https://kabutan.jp/stock/kabuka?code=${code}`;
  await new Promise(resolve => setTimeout(resolve, Math.random() * 1000 + 500));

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
    validateStatus: (status) => status >= 200 && status < 300,
  });

  const html = response.data;
  const stockInfo = parseStockInfo(html);
  const stockPrices = parseStockPrices(html);

  if (!stockInfo) {
    throw new Error('Failed to parse stock data from kabutan.jp');
  }

  const enrichedPrices = stockPrices.map(price => ({
    ...price,
    per: stockInfo.per,
    pbr: stockInfo.pbr,
    dividend: stockInfo.dividend,
    code: stockInfo.code,
  }));

  return { info: stockInfo, prices: enrichedPrices };
}

// --- Main Route: Yahoo Finance (primary) + kabutan.jp (supplement/fallback) ---

router.get('/data', async (req, res) => {
  try {
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({ error: 'Stock code is required' });
    }

    // Strategy 1: Try Yahoo Finance for price data, then supplement with kabutan.jp for extra fields
    try {
      const yahooData = await fetchFromYahooFinance(code);
      console.log(`[Yahoo Finance] Successfully fetched data for ${code}`);

      // Try to supplement with kabutan.jp for PER, PBR, industry, etc.
      try {
        const kabutanData = await fetchFromKabutan(code);
        console.log(`[kabutan.jp] Successfully supplemented data for ${code}`);

        // Merge: use kabutan's extra fields (per, pbr, dividend, industry, marketCap, etc.)
        // but keep Yahoo's price data (more reliable from servers)
        const mergedInfo = {
          ...yahooData.info,
          industry: kabutanData.info.industry || yahooData.info.industry,
          per: kabutanData.info.per || yahooData.info.per,
          pbr: kabutanData.info.pbr || yahooData.info.pbr,
          dividend: kabutanData.info.dividend || yahooData.info.dividend,
          creditRatio: kabutanData.info.creditRatio || yahooData.info.creditRatio,
          marketCap: kabutanData.info.marketCap || yahooData.info.marketCap,
          unit: kabutanData.info.unit || yahooData.info.unit,
          earningsDate: kabutanData.info.earningsDate || yahooData.info.earningsDate,
        };

        // Also enrich prices with extra fields from kabutan
        const enrichedPrices = yahooData.prices.map(price => ({
          ...price,
          per: mergedInfo.per,
          pbr: mergedInfo.pbr,
          dividend: mergedInfo.dividend,
        }));

        return res.json({ info: mergedInfo, prices: enrichedPrices });
      } catch (kabutanError) {
        // kabutan supplement failed, return Yahoo data as-is
        console.warn(`[kabutan.jp] Supplement failed for ${code}: ${kabutanError.message}`);
        return res.json(yahooData);
      }
    } catch (yahooError) {
      console.warn(`[Yahoo Finance] Failed for ${code}: ${yahooError.message}, falling back to kabutan.jp`);
    }

    // Strategy 2: Fallback to kabutan.jp only
    try {
      const data = await fetchFromKabutan(code);
      console.log(`[kabutan.jp] Successfully fetched data for ${code} (fallback)`);
      return res.json(data);
    } catch (kabutanError) {
      console.warn(`[kabutan.jp] Failed for ${code}: ${kabutanError.message}`);
    }

    res.status(502).json({
      error: 'Failed to fetch stock data from all sources',
      details: 'Both Yahoo Finance and kabutan.jp are unavailable',
    });
  } catch (error) {
    console.error('Error in stock data endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      details: error.message
    });
  }
});

export default router;
