'use strict';

let chart = null;
let forecastChart= null;
let latest = null;
let watchlist = [];

const el = (id) => document.getElementById(id);
function money(value){
    if(value === null || value === undefined || value === ''){
        return 'Data unavailable';
    }
    const number = Number(value);
    if(!Number.isFinite(number)){
        return 'Data unavailable';
    }
    return '$' + number.toLocaleString('en-US', {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
    })
}
function errorMessage(data, fallback){
    return data?.detail || data?.message || data?.error || fallback;
}
function readWatchlist(){
    try{
        const saved = JSON.parse(localStorage.getItem('fuel-watchlist')||'[]');
        watchlist = Array.isArray(saved) ? saved.filter((item) => fuels.some((fuel) => fuel[0] === item)): [];
    }catch (error){
        console.warn('Watchlist storage unavailable', error);
        watchlist = [];
    }
}
function saveWatchlist(){
    try{
        localStorage.setItem('fuel-watchlist',JSON.stringify(watchlist));
    }catch (error){
        console.warn("watchlist could not be saved", error);
    }
}
function renderWatchlist(){
    const container = el('watchlist');
    container.replaceChildren();
    if(watchlist.length === 0){
        container.textContent = 'No fuels saved yet.';
        return;
    }
    for(const symbol of watchlist){
        const row = document.createElement('div');
        row.className = 'watch-entry';
        const open = document.createElement('button');
        open.type = 'button';
        open.textContent = fuelName(symbol);
        open.addEventListener('click', () => {
            el('symbol').value = symbol;
            setView('analysis');
            loadFuel();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove-fuel';
        remove.textContent = 'Remove ' + fuelName(symbol);
        remove.addEventListener('click', () => {
            watchlist = watchlist.filter((item) => item !== symbol);
            saveWatchlist();
            renderWatchlist();
        });
        row.append(open, remove);
        container.append(row);
    }
}
function setView(view){
    const views = {
        overview: ['searchPanel', 'metricsPanel', 'analysisPanel', 'advisorPanel', 'forecastPanel', 'watchPanel'],
        analysis: ['searchPanel', 'metricsPanel', 'analysisPanel', 'forecastPanel', 'advisorPanel'],
        watchlist: ['watchPanel'],
        forecast: ['searchPanel', 'metricsPanel', 'forecastPanel'],
        advisor: ['searchPanel', 'metricsPanel', 'advisorPanel']
    };
    const headings = {
        overview: ['FUEL INTELLIGENCE / OVERVIEW', 'Fuel Price Dashboard'],
        analysis: ['FUEL INTELLIGENCE / ANALYSIS', 'Fuel Price Analysis'],
        watchlist: ['FUEL INTELLIGENCE / WATCHLIST', 'Your Watchlist'],
        forecast: ['FUEL INTELLIGENCE / FORECAST', 'Fuel Price Forecast'],
        advisor: ['FUEL INTELLIGENCE / ADVISOR', 'Fuel Cost Advisor']
    };
    const selected = Object.hasOwn(views, view) ? view : 'overview';
    for(const id of ['searchPanel', 'metricsPanel', 'analysisPanel', 'advisorPanel', 'forecastPanel', 'watchPanel']){
        el(id).hidden = !views[selected].includes(id);
    }
    for(const button of document.querySelectorAll('[data-view]')){
        const active = button.dataset.view === selected;
        button.classList.toggle('active', active);
        button.setAttribute('aria-current', active ? 'page' : 'false');
    }
    document.querySelector('header .eyebrow').textContent = headings[selected][0];
    document.querySelector('header h1').textContent = headings[selected][1];
    el('status').hidden = selected === 'watchlist';
    if(latest && (selected === 'analysis' || selected === 'overview')){
        requestAnimationFrame(() => drawChart(activeRange()));
    }
    if(forecastChart && (selected === 'forecast' || selected === 'overview' || selected === 'analysis')){
        requestAnimationFrame(() => forecastChart.resize());
    }
}
function activeRange(){
    return Number(document.querySelector('.range.active')?.dataset.count || 26);
}
function movingAverage(points, index){
    if(index < 19){
        return null;}
    const window = points.slice(index - 19, index + 1);
    const sum = window.reduce((total,point) => total + Number(point.price), 0);
    return sum/20;
}
function drawChart(count){
    if(!latest || typeof Chart === 'undefined'){
        return;}
    const all = latest.points;
    const points = all.slice(-count);
    const average = all.map((point, index) => movingAverage(all, index)).slice(-count);
    if(chart){
        chart.destroy();}
    chart = new Chart(el('chart'), {
            type: 'line',
            data: {
                labels: points.map((point) => point.date),
                datasets: [
                    {
                        label: 'Weekly price',
                        data: points.map((point) => Number(point.price)),
                        borderColor: '#087d81',
                        fill: true,
                        backgroundColor: 'rgba(8, 125, 129, 0.09)',
                        tension: 0.22,
                        pointRadius: 0,
                        borderWidth: 2.5
                    },
                    {
                        label: '20-week SMA',
                        data: average,
                        borderColor: '#d67829'
                    }
                ]
            },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {display: false},
                tooltip: {
                    callbacks: {
                        label: (context) => context.dataset.label + ': ' + money(context.parsed.y) + '/gal'
                    }
                }
            },
            scales: {
                x: {
                    ticks: {color: '#667684', maxTicksLimit: 7},
                    grid: {display: false}
                },
                y: {
                    ticks: {color: '#667684', callback: (value) => money(value)},
                    grid: {color: '#e0e7e9'}
                }
            }
        }
    });
}
let loadVersion = 0;
function resetDisplay() {
    latest = null;
    for (const id of ['price', 'high', 'low', 'sma', 'observations', 'date']) el(id).textContent = '—';
    el('change').textContent = 'Weekly change unavailable';
    el('change').className = '';
    el('chartSymbol').textContent = 'Fuel';
    el('asof').textContent = 'Select a fuel to load historical prices.';
    el('trend').textContent = 'Awaiting analysis';
    el('analysis').textContent = 'Weekly prices are compared against the 20-week moving average.';
    el('forecastResults').hidden = true;
    el('forecastStatus').textContent = 'Load a fuel to generate a forecast.';
    el('predictButton').disabled = true;
    el('addwatch').disabled = true;
    if (chart) { chart.destroy(); chart = null; }
    if (forecastChart) { forecastChart.destroy(); forecastChart = null; }
}
async function loadFuel(){
    const symbol = el('symbol').value.trim().toUpperCase();
    if(!fuels.some((fuel) => fuel[0] === symbol)){
        el('status').textContent = 'Choose regular, midgrade, premium or diesel.';
        return;
    }
    const version = ++loadVersion;
    resetDisplay();
    el('search').disabled = true;
    el('status').textContent = 'Loading ' + fuelName(symbol) + ' historical prices...';
    try{
        const response = await fetch('/api/fuel/' + encodeURIComponent(symbol));
        const data = await response.json();
        if (version !== loadVersion) return;
        if(!response.ok){
            throw new Error(errorMessage(data, 'The EIA API returned no historical prices.'));
        }
        if(!Array.isArray(data.points) || data.points.length === 0){
            throw new Error('The EIA API returned no historical prices.');
        }
        latest = data;
        el('forecastResults').hidden = true;
        el('forecastStatus').textContent = data.points.length >= 30 ? 'Ready to forecast ' + fuelName(data.symbol) + '.' : 'At least 30 valid weekly prices are needed to forecast.';
        el('status').textContent = (data.source || 'Historical data') + ' · As of ' + data.asOf;
        el('price').textContent = money(data.price);
        el('high').textContent = money(data.high);
        el('low').textContent = money(data.low);
        el('sma').textContent = money(data.sma20);
        const change = Number(data.change);
        const percent = Number(data.changePercent);
        const changeLabel = Number.isFinite(change) && Number.isFinite(percent)
            ? (change >= 0 ? '+' : '') + change.toFixed(3) + ' USD/gal (' + (percent >= 0 ? '+' : '') + percent.toFixed(2) + '%) vs prior week'
            : 'Weekly change unavailable';
        el('change').textContent = changeLabel;
        el('change').className = change > 0 ? 'negative' : change < 0 ? 'positive' : '';
        el('chartSymbol').textContent = fuelName(data.symbol);
        el('asof').textContent = 'Weekly U.S. retail average · as of ' + data.asOf;
        el('trend').textContent = (data.trend || 'Unknown') + ' price trend';
        el('analysis').textContent = data.analysis || 'Historical analysis unavailable';
        el('observations').textContent = Number(data.observationCount || data.points.length).toLocaleString('en-US');
        el('date').textContent = data.asOf;
        el('predictButton').disabled = data.points.length < 30;
        el('addwatch').disabled = false;
        drawChart(activeRange());
        if(typeof Chart === 'undefined') el('status').textContent += ' · Chart.js did not load; check your connection.';
    }catch(error){
        if (version === loadVersion) el('status').textContent = 'Unable to load ' + fuelName(symbol) + ': ' + error.message;
    }finally{
        if (version === loadVersion) el('search').disabled = false;
    }
}
// A fixed directory of EIA national retail-price series supported by the backend.
const fuels = [
    ['REGULAR', 'Regular gasoline', 'Gasoline'],
    ['MIDGRADE', 'Midgrade gasoline', 'Gasoline'],
    ['PREMIUM', 'Premium gasoline', 'Gasoline'],
    ['DIESEL', 'Diesel', 'Diesel']
];
function fuelName(symbol) {
    return fuels.find((fuel) => fuel[0] === symbol)?.[1] || symbol;
}
function initializeDirectory(){
    const sector = el('sector');
    const industries = [...new Set(fuels.map((company) => company[2]))].sort();
    for(const industry of industries){
        const option = document.createElement('option');
        option.value = industry;
        option.textContent = industry;
        sector.append(option);
    }
    sector.addEventListener('change', renderFuels);
    el('companySearch').addEventListener('input', renderFuels);
    renderFuels();
}
function renderFuels(){
    const term = el('companySearch').value.trim().toLowerCase();
    const industry = el('sector').value;
    const container = el('companyList');
    container.replaceChildren();

    const matches = fuels.filter((company) => {
        const sectorMatches = industry === 'all' || company[2] === industry;
        const textMatches = company[0].toLowerCase().includes(term) || company[1].toLowerCase().includes(term);
        return sectorMatches && textMatches;
    });
    for(const [ticker, name, category] of matches){
        const button = document.createElement('button');
        const title = document.createElement('strong');
        const detail = document.createElement('small');

        button.type = 'button';
        button.className = 'company-item';
        title.textContent = name;
        detail.textContent = category;
        button.append(title,detail);
        button.addEventListener('click', () =>{
            el('symbol').value = ticker;
            setView('analysis');
            loadFuel();});
        container.append(button);
    }
    if(matches.length === 0){
        container.textContent = 'No fuels match your search.';
    }
}


function addChat(message, role) {//chatbot
    const item = document.createElement('div');
    item.className = 'chatmsg ' + role;
    item.textContent = message;
    el('chatMessages').append(item);
    el('chatMessages').scrollTop = el('chatMessages').scrollHeight;
}
function advisorReply(question) {
    const text = question.toLowerCase();
    const caution = 'Estimates use the U.S. retail average, not your local station price.';
    if (/hello|^hi\b|help/.test(text)) {
        return 'Ask about filling a tank, waiting, price trends, risk, or fuel costs. ' + caution;
    }
    if (!latest) {
        return 'Load a fuel first to receive historical-data analysis.';
    }
    const price = Number(latest.price);
    const average = Number(latest.sma20);
    const percent = Number(latest.changePercent);
    const relation = price > average ? 'above' : price < average ? 'below' : 'equal to';
    const snapshot = fuelName(latest.symbol) + ' averaged ' + money(price) + '/gal on ' +
        latest.asOf + ', ' + relation + ' its 20-week moving average (' + money(average) + '/gal). Weekly change: '
        + (Number.isFinite(percent) ? percent.toFixed(2) + '%' : 'unavailable') + '.';
    if (/wait|buy|hold/.test(text)) {
        return snapshot + '\nCompare local station prices and refuel when needed. Historical trends do not guarantee a lower price next week. ' + caution;
    }
    if (/cost|gallon|tank|fill|refuel/.test(text)) {
        const match = text.match(/(-?\d+(?:\.\d+)?)\s*(?:gallons?|gal)\b/);
        const gallons = match ? Number(match[1]) : 15;
        if (!Number.isFinite(gallons) || gallons <= 0 || gallons > 1000)
            return 'Enter a positive amount of up to 1,000 gallons, e.g. “Cost of 12 gallons”.';
        const cost = (gallons * price).toLocaleString('en-US', {style: 'currency', currency: 'USD'});
        return snapshot + '\nESTIMATED COST: ' + gallons + ' gallons × ' + money(price) +
            '/gal = ' + cost + '. ' + caution;
    }
    if (/risk|safe|volatil|uncertain/.test(text)) {
        return snapshot + '\nFuel prices can shift with crude oil prices, seasonal demand, refinery supply and local conditions. Linear regression does not model these drivers. ' + caution;
    }
    if (/trend|average|sma|predict|forecast|up|down/.test(text)) {
        return snapshot + '\nTREND: ' + latest.trend + '. A moving average smooths past observations; use the forecast panel to compare the model with a baseline. ' + caution;
    }
    return snapshot + '\nAsk about fuel costs, refueling, risk or the historical trend. ' + caution;
}
// Accept either the original ForecastService JSON or the simpler
function normalizePredictions(result, lastDate)
{
    const entries = Array.isArray(result.predictions)
        ? result.predictions
        : Array.isArray(result.forecast)
            ? result.forecast
            : [];
    const start = new Date(lastDate + 'T12:00:00');
    let cursor = new Date(start);
    function nextWeek() {
        cursor.setDate(cursor.getDate() + 7);
        const year = cursor.getFullYear();
        const month = String(cursor.getMonth() + 1).padStart(2, '0');
        const day = String(cursor.getDate()).padStart(2, '0');
        return year + '-' + month + '-' + day;
    }
    return entries.map((entry) => {
        const date = nextWeek();
        const rawPrice = entry.predictedPrice;
        const price = rawPrice === null || rawPrice === undefined || rawPrice === ''
            ? NaN
            : Number(rawPrice);
        return {
            date: entry.date || date,
            predictedPrice: Number.isFinite(price) ? price : null
        };
    });
}
function buildForecastTable(predictions) {
    const table = document.createElement('table');
    table.className = 'prediction-table';
    const heading = document.createElement('tr');
    for (const title of ['Forecast week', 'Predicted price (USD/gal)']) {
        const cell = document.createElement('th');
        cell.textContent = title;
        heading.append(cell);
    }
    table.append(heading);
    for (const prediction of predictions) {
        const row = document.createElement('tr');
        const dateCell = document.createElement('td');
        const priceCell = document.createElement('td');
        dateCell.textContent = prediction.date;
        priceCell.textContent = money(prediction.predictedPrice);
        row.append(dateCell, priceCell);
        table.append(row);
    }
    el('forecastTable').replaceChildren(table);
}
function drawForecast(predictions) {
    if (typeof Chart === 'undefined') {
        return false; // Keep the numerical forecast available if the CDN is blocked.
    }
    const history = latest.points.slice(-30);
    const labels = history.map((point) =>
        point.date).concat(predictions.map((point) => point.date));
    const actual = history.map((point) =>
        Number(point.price)).concat(Array(predictions.length).fill(null));
    const predicted = Array(history.length - 1).fill(null)
        .concat([Number(history[history.length - 1].price)])
        .concat(predictions.map((point) => point.predictedPrice));
    if (forecastChart) {
        forecastChart.destroy();
    }
    forecastChart = new Chart(el('forecastChart'), {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Historical price',
                    data: actual,
                    borderColor: '#087d81',
                    pointRadius: 0,
                    borderWidth: 2
                },
                {
                    label: 'Experimental forecast',
                    data: predicted,
                    borderColor: '#d67829',
                    borderDash: [7, 4],
                    pointRadius: 3,
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: '#344655' } }
            },
            scales: {
                x: {
                    ticks: { color: '#667684', maxTicksLimit: 8 },
                    grid: { display: false }
                },
                y: {
                    ticks: { color: '#667684', callback: (value) => money(value) },
                    grid: { color: '#e0e7e9' }
                }
            }
        }
    });
    return true;
}
async function generateForecast() {
    if (!latest) {
        el('forecastStatus').textContent = 'Load a fuel first.';
        return;
    }
    const symbol = latest.symbol;
    const weeks = Number(el('forecastDays').value);
    const version = loadVersion;
    el('predictButton').disabled = true;
    el('forecastStatus').textContent = 'Calculating forecast...';
    try {
        const url = '/api/forecast/' + encodeURIComponent(symbol) + '?weeks=' + weeks;
        const response = await fetch(url);
        const result = await response.json();
        if (!response.ok) {
            throw new Error(errorMessage(result, 'Forecast endpoint unavailable'));
        }
        if (version !== loadVersion || !latest || latest.symbol !== symbol) return;
        const predictions = normalizePredictions(result, result.asOf ||
            latest.asOf);
        if (predictions.length === 0) {
            throw new Error('The backend returned no forecast rows.');
        }
        const valid = predictions.filter((item) => item.predictedPrice !== null && item.predictedPrice >= 0);
        if (valid.length !== weeks || predictions.length !== weeks) {
            throw new Error('The backend returned no numeric predicted prices. Check the forecast JSON.');
        }
        el('forecastResults').hidden = false;
        el('forecastMAE').textContent = money(result.validationMAE);
        el('baselineMAE').textContent = money(result.naiveValidationMAE);
        el('forecastWarning').textContent = (result.method || result.model ||
            'Linear regression') + '. ' + (result.warning || result.disclaimer || 'Educational estimates only; not financial advice.');
        buildForecastTable(predictions);
        const chartReady = drawForecast(predictions);
        el('forecastStatus').textContent = 'Forecast for ' + fuelName(symbol) + ' · based on historical data as of ' + (result.asOf || latest.asOf) + ' · not live' +
            (chartReady ? '' : ' · Chart.js unavailable; numerical forecast shown below.');
    } catch (error) {
        if (version === loadVersion) {
            el('forecastResults').hidden = true;
            el('forecastStatus').textContent = 'Forecast unavailable: ' + error.message;
        }
    } finally {
        if (version === loadVersion) el('predictButton').disabled = !latest || latest.points.length < 30;
    }
}
// Register all buttons only after the HTML document has loaded.
function initialize() {
    readWatchlist();
    renderWatchlist();
    initializeDirectory();
    for (const button of document.querySelectorAll('[data-view]')) {
        button.addEventListener('click', () => setView(button.dataset.view));
    }
    el('search').addEventListener('click', loadFuel);
    for (const button of document.querySelectorAll('[data-symbol]')) {
        button.addEventListener('click', () => {
            el('symbol').value = button.dataset.symbol;
            loadFuel();
        });
    }
    for (const button of document.querySelectorAll('.range')) {
        button.addEventListener('click', () => {
            for (const item of document.querySelectorAll('.range')) {
                item.classList.remove('active');
            }
            button.classList.add('active');
            drawChart(activeRange());
        });
    }
    el('addwatch').addEventListener('click', () => {
        if (!latest) {
            el('status').textContent = 'Load a fuel before adding it to the watchlist.';
            return;
        }
        if (!watchlist.includes(latest.symbol)) {
            watchlist.push(latest.symbol);
            saveWatchlist();
            renderWatchlist();
        }
    });
    el('advisorForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const input = el('advisorQuestion');
        const question = input.value.trim();
        if (!question) {
            return;
        }
        addChat(question, 'user');
        addChat(advisorReply(question), 'bot');
        input.value = '';
    });
    for (const button of document.querySelectorAll('[data-prompt]')) {
        button.addEventListener('click', () => {
            setView('advisor');
            addChat(button.dataset.prompt, 'user');
            addChat(advisorReply(button.dataset.prompt), 'bot');
        });
    }
    el('predictButton').addEventListener('click', generateForecast);
    setView('overview');
    loadFuel();
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
} else {
    initialize();
}
