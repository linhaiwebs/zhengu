// 测试脚本 - 验证股票数据获取
async function testStockFetch() {
  try {
    const stockUrl = 'https://kabutan.jp/stock/kabuka?code=7203'; // 使用丰田股票代码测试

    console.log('正在请求:', stockUrl);

    const response = await fetch(stockUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'ja,en-US;q=0.7,en;q=0.3',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      }
    });

    console.log('响应状态:', response.status, response.statusText);
    console.log('响应头:', Object.fromEntries(response.headers.entries()));

    if (!response.ok) {
      console.error('请求失败');
      return;
    }

    const html = await response.text();
    console.log('获取到的HTML长度:', html.length);
    console.log('HTML前500字符:', html.substring(0, 500));

    // 检查是否包含关键信息
    const hasCode = html.includes('inline-block');
    const hasPrice = html.includes('kabuka');
    console.log('包含股票代码:', hasCode);
    console.log('包含价格信息:', hasPrice);

  } catch (error) {
    console.error('测试出错:', error);
  }
}

testStockFetch();
