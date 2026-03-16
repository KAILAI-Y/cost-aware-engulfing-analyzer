const template = `
<style>
  :host {
    color: #1f2a37;
    font-size: 13px;
    font-family: "IBM Plex Sans", "Manrope", "Segoe UI", sans-serif;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    --row-height: 62px;
  }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-thumb { background: rgba(31, 42, 55, 0.18); border-radius: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  div {
    box-sizing: border-box;
  }
  .container {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: #fbfcfd;
    min-height: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: var(--row-height);
    border-bottom: 1px solid #d8dee6;
    background: linear-gradient(180deg, #ffffff, #f6f8fb);
  }
  .head-label {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    min-width: 50px;
    height: 100%;
    padding: 0 14px;
    font-weight: 700;
    font-size: 13px;
    letter-spacing: 0.02em;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    border-bottom: 1px solid #dfe4ea;
    gap: 8px;
    padding: 8px;
    background: #f6f8fb;
  }
  .stat {
    padding: 9px 10px;
    text-align: center;
    background: #fff;
    border-radius: 9px;
    border: 1px solid #dde4ed;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  }
  .stat-label {
    font-size: 11px;
    color: #657383;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .stat-value {
    margin-top: 3px;
    font-size: 15px;
    font-weight: 700;
  }
  .stat-value.up {
    color: #d14343;
  }
  .stat-value.down {
    color: #0f8f46;
  }
  .rows {
    flex: 1 1 auto;
    min-height: 0;
    height: auto;
    overflow: hidden;
    overflow-y: scroll;
    padding: 4px 0;
  }
  .row {
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: var(--row-height);
    margin: 0 8px 6px;
    padding: 9px 10px;
    cursor: pointer;
    font-size: 13px;
    border: 1px solid #dfe4ea;
    border-radius: 10px;
    background: #fff;
    transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
  }
  .row.active {
    border-color: #1b6ee9;
    box-shadow: 0 0 0 2px rgba(27, 110, 233, 0.12);
    transform: translateY(-1px);
  }
  .row-line {
    display: flex;
    align-items: center;
    width: 100%;
  }
  .row-line + .row-line {
    margin-top: 4px;
    font-size: 11px;
    color: #5f6e7f;
    flex-wrap: wrap;
    gap: 6px 10px;
  }
  .row-code {
    font-weight: 600;
    margin-right: 8px;
    color: #1f2a37;
  }
  .row-time {
    flex-grow: 1;
    color: #4d5a68;
  }
  .row-type {
    font-size: 11px;
    text-transform: uppercase;
    padding: 2px 7px;
    border-radius: 10px;
    background: #ecf1f7;
    color: #3f4d5c;
    border: 1px solid #d0dae7;
  }
  .row-metric {
    font-variant-numeric: tabular-nums;
    margin-right: 10px;
  }
  .row-metric.tp {
    white-space: nowrap;
    margin-left: auto;
    margin-right: 0;
  }
  .row-metric .metric-label {
    margin-right: 3px;
    color: #657383;
  }
  .row-metric.pnl.up {
    color: #d14343;
  }
  .row-metric.pnl.down {
    color: #0f8f46;
  }
  .row-metric.side.up {
    color: #d14343;
  }
  .row-metric.side.down {
    color: #0f8f46;
  }
</style>
<div class="container">
  <div class="head">
    <div class="head-label">Signals</div>
  </div>
  <div class="stats">
    <div class="stat">
      <div class="stat-label">Count</div>
      <div class="stat-value" data-stat="count">0</div>
    </div>
    <div class="stat">
      <div class="stat-label">Win Rate</div>
      <div class="stat-value" data-stat="winRate">-</div>
    </div>
    <div class="stat">
      <div class="stat-label">Avg PnL</div>
      <div class="stat-value" data-stat="avgPnL">-</div>
    </div>
    <div class="stat">
      <div class="stat-label">Avg Gain</div>
      <div class="stat-value" data-stat="avgGain">-</div>
    </div>
    <div class="stat">
      <div class="stat-label">Avg Loss</div>
      <div class="stat-value" data-stat="avgLoss">-</div>
    </div>
    <div class="stat">
      <div class="stat-label">Avg Short Edge</div>
      <div class="stat-value" data-stat="avgShortEdge">-</div>
    </div>
    <div class="stat">
      <div class="stat-label">Win / Loss</div>
      <div class="stat-value" data-stat="winLoss">-</div>
    </div>
    <div class="stat">
      <div class="stat-label">Invalid</div>
      <div class="stat-value" data-stat="invalidCount">0</div>
    </div>
  </div>
  <div class="rows"></div>
</div>
`

class MyComponent extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    const tpl = document.createElement('template');
    tpl.innerHTML = template;
    const clone = tpl.content.cloneNode(true);
    shadow.appendChild(clone);
  }

  connectedCallback() {
    this.signals = []
    this.stats = {}
    this.label = this.getAttribute('type') || 'Signals'
    this.shadowRoot.querySelector('.head-label').innerHTML = this.label
  }
}

MyComponent.prototype.setData = function({signals = [], stats = {}} = {}) {
  this.signals = signals
  this.stats = stats
  this.render()
}

MyComponent.prototype.render = function() {
  const stats = this.stats || {}
  const winRateValue = typeof stats.winRate === 'number' ? stats.winRate : null
  const avgPnLValue = typeof stats.avgPnL === 'number' ? stats.avgPnL : null
  const winRate = winRateValue !== null ? `${(winRateValue * 100).toFixed(2)}%` : '-'
  const avgPnL = avgPnLValue !== null ? `${(avgPnLValue * 100).toFixed(4)}%` : '-'
  this.shadowRoot.querySelector('[data-stat="count"]').innerHTML = stats.count ?? this.signals.length

  const winRateEl = this.shadowRoot.querySelector('[data-stat="winRate"]')
  winRateEl.innerHTML = winRate
  winRateEl.classList.toggle('up', winRateValue !== null && winRateValue >= 0.5)
  winRateEl.classList.toggle('down', winRateValue !== null && winRateValue < 0.5)

  const avgPnLEl = this.shadowRoot.querySelector('[data-stat="avgPnL"]')
  avgPnLEl.innerHTML = avgPnL
  avgPnLEl.classList.toggle('up', avgPnLValue !== null && avgPnLValue >= 0)
  avgPnLEl.classList.toggle('down', avgPnLValue !== null && avgPnLValue < 0)

  const avgGainValue = typeof stats.avgGain === 'number' ? stats.avgGain : null
  const avgLossValue = typeof stats.avgLoss === 'number' ? stats.avgLoss : null
  const avgSideEdgeValue = typeof stats.avgSideEdge === 'number' ? stats.avgSideEdge : null

  const avgGainEl = this.shadowRoot.querySelector('[data-stat="avgGain"]')
  const avgLossEl = this.shadowRoot.querySelector('[data-stat="avgLoss"]')
  const avgShortEdgeEl = this.shadowRoot.querySelector('[data-stat="avgShortEdge"]')
  const winLossEl = this.shadowRoot.querySelector('[data-stat="winLoss"]')
  const invalidEl = this.shadowRoot.querySelector('[data-stat="invalidCount"]')

  const avgGainText = avgGainValue !== null ? `${(avgGainValue * 100).toFixed(2)}%` : '-'
  const avgLossText = avgLossValue !== null ? `${(avgLossValue * 100).toFixed(2)}%` : '-'
  const avgSideEdgeText = avgSideEdgeValue !== null ? `${(avgSideEdgeValue * 100).toFixed(2)}%` : '-'
  avgGainEl.innerHTML = avgGainText
  avgLossEl.innerHTML = avgLossText
  avgShortEdgeEl.innerHTML = avgSideEdgeText
  avgGainEl.classList.toggle('up', avgGainValue !== null && avgGainValue >= 0)
  avgLossEl.classList.toggle('down', avgLossValue !== null && avgLossValue < 0)
  avgShortEdgeEl.classList.toggle('up', avgSideEdgeValue !== null && avgSideEdgeValue >= 0)
  avgShortEdgeEl.classList.toggle('down', avgSideEdgeValue !== null && avgSideEdgeValue < 0)

  const winCount = stats.winCount ?? ''
  const lossCount = stats.lossCount ?? ''
  winLossEl.innerHTML = `${winCount} / ${lossCount}`
  invalidEl.innerHTML = stats.invalidCount ?? 0

  const headLabel = this.shadowRoot.querySelector('.head-label')
  const parts = [this.label]
  if (stats.horizon) parts.push(`${stats.horizon} bars`)
  if (stats.bodyRatio) parts.push(`body≥${stats.bodyRatio}`)
  if (stats.atrEnabled) {
    if (stats.atrPeriod) parts.push(`ATR(${stats.atrPeriod})`)
    if (stats.atrMultiplier) parts.push(`x${stats.atrMultiplier}`)
  } else {
    parts.push('ATR off')
  }
  headLabel.innerHTML = parts.join(' · ')

  const htmls = []
  for (const item of this.signals) {
    const pnlValue = typeof item.pnl === 'number' ? (item.pnl * 100).toFixed(2) + '%' : ''
    const sideEdgeValueRaw = typeof item.pnl === 'number' ? -item.pnl : null
    const sideEdgeValue = sideEdgeValueRaw !== null ? (sideEdgeValueRaw * 100).toFixed(2) + '%' : ''
    const volText = typeof item.volumeRatio === 'number' ? `Vol ${item.volumeRatio}` : ''
    const trendText = typeof item.trendScore === 'number' ? `Trend ${(item.trendScore).toFixed(1)}` : ''
    const tpText = item.takeProfitHit ? 'TP ✓' : ''
    const pnlClass = typeof item.pnl === 'number' ? (item.pnl >= 0 ? 'up' : 'down') : ''
    const sideClass = sideEdgeValueRaw !== null ? (sideEdgeValueRaw >= 0 ? 'up' : 'down') : ''
    const html = `<div class="row" data-code="${item.code || ''}" data-time="${item.time}" data-type="${item.type}">
      <div class="row-line">
        <div class="row-code">${item.code || ''}</div>
        <div class="row-time">${item.time || ''}</div>
        <div class="row-type">${item.type || ''}</div>
      </div>
      <div class="row-line">
        <div class="row-metric pnl ${pnlClass}"><span class="metric-label">PnL</span>${pnlValue}</div>
        <div class="row-metric side ${sideClass}"><span class="metric-label">做空收益</span>${sideEdgeValue}</div>
        <div class="row-metric">${volText}</div>
        <div class="row-metric">${trendText}</div>
        <div class="row-metric tp">${tpText}</div>
      </div>
    </div>`
    htmls.push(html)
  }
  this.shadowRoot.querySelector('.rows').innerHTML = htmls.join('\n')

  this.shadowRoot.querySelectorAll('.row').forEach(el => {
    el.addEventListener('click', event => {
      this.shadowRoot.querySelectorAll('.row').forEach(el => {
        el.classList.remove('active')
      })
      el.classList.add('active')
      const {code, time} = event.currentTarget.dataset
      this.dispatchEvent(new CustomEvent('select', {detail: {code, time}}))
    })
  })
}

customElements.define('stock-labels', MyComponent);
