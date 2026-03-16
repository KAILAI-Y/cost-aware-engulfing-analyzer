import '../js/date.js'

const template = `
<style>
  div {
    box-sizing: border-box;
  }
  canvas {
    display: block;
  }
  .container {
    position: relative;
    width: 100%;
    height: 100%;
    font-size: 13px;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    --headHeight: 50px;
    --footHeight: 50px;
    --yAxisWidth: 50px;
  }
  .tips {
    position: absolute;
    top: var(--headHeight);
    left: 50%;
    z-index: 2;
    transform: translateX(-50%);
    display: none;
    align-items: center;
    justify-content: center;
  }
  .tip {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    padding-top: 3px;
    padding-left: 6px;
    color: #333;
  }
  .tip span {
    padding-left: 2px;
  }
  .body {
    position: relative;
  }
  .overlay {
    position: absolute;
    top: var(--headHeight);
    left: var(--yAxisWidth);
    right: var(--yAxisWidth);
  }
  .details {
    display: none;
    position: absolute;
    left: auto;
    right: calc(var(--yAxisWidth) + 1px);
    bottom: calc(var(--footHeight) + 1px);
    padding: 5px 10px;
    color: #fff;
    border-radius: 3px;
    background-color: rgba(0, 0, 0, 0.7);
  }
  .marker-tooltip {
    display: none;
    position: absolute;
    z-index: 4;
    left: 0;
    top: 0;
    max-width: 260px;
    padding: 6px 8px;
    color: #fff;
    border-radius: 6px;
    background-color: rgba(0, 0, 0, 0.8);
    font-size: 12px;
    line-height: 1.35;
    pointer-events: none;
    white-space: pre-line;
  }
  .detail {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-width: 100px;
  }
  .detail + .detail {
    margin-top: -2px;
  }
  .detail-label {
    flex-shrink: 0;
    margin-right: 10px;
  }
  .detail-value {
    flex-shrink: 0;
  }
</style>
<div class="container">
  <div class="tips">
    <div class="tip"><span class="tip-time"></span></div>
    <div class="tip">close:<span class="tip-close"></span></div>
    <div class="tip">volume:<span class="tip-volume"></span></div>
    <div class="tip">rise:<span class="tip-rise"></span></div>
  </div>
  <div class="body">
    <canvas id="canvas" width="900" height="600"></canvas>
    <div class="overlay">
      <canvas id="overlay" width="800" height="520"></canvas>
    </div>
  </div>
  <div class="details"></div>
  <div class="marker-tooltip"></div>
</div>
`

class MyComponent extends HTMLElement {
  constructor() {
    super()
    const shadow = this.attachShadow({mode: 'open'})
    const tpl = document.createElement('template')
    tpl.innerHTML = template
    const clone = tpl.content.cloneNode(true)
    shadow.appendChild(clone)
    this.pendingMarkers = []
  }
  
  connectedCallback() {
    const container = this.shadowRoot.querySelector('.container')
    this.canvas = this.shadowRoot.getElementById('canvas')
    this.ctx = this.canvas.getContext('2d')
    this.overlayCanvas = this.shadowRoot.getElementById('overlay')
    this.overlayCanvasCtx = this.overlayCanvas.getContext('2d')

    this.init()

    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        this.init()
        this.drawChart()
      })
      this.resizeObserver.observe(container)
    }

    container.addEventListener('click', event => {
      const rect = container.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      for (const text of this.clickableTexts) {
        if (x > text.x && x < text.x + text.width && y > text.y - 20 && y < text.y + 10) {
          if (text.type === 'type') {
            const type = text.value
            const {code, time} = this.stock
            this.setData({code, time, type}, true)
          } else {
            if (text.type === 'code' || text.type === 'time') {
              console.log('label clicked:', text.type, text.value)
              this.dispatchEvent(new CustomEvent('labelClicked', {detail: {value: text.type}}))
            }
          }
        }
      }
    })

    container.addEventListener('wheel', event => {
      event.preventDefault()
      const deltaY = event.deltaY
      if (deltaY < 0 && this.limit > 20) {
        this.limit -= 10
      }
      if (deltaY > 0 && this.limit < 1000) {
        this.limit += 10
      }
      this.drawChart()
    })

    this.overlayCanvas.addEventListener('mousemove', event => {
      if (!this.stock?.data?.length) return
      const rect = this.overlayCanvas.getBoundingClientRect()
      const mouseX = event.clientX - rect.left
      const mouseY = event.clientY - rect.top
      let barIndex = Math.floor((mouseX- this.leftPadding - this.barWidth / 2) / (this.barWidth + this.barGap))
      if (mouseY > this.overlayCanvas.height - 10) barIndex = -1 // 避免在点击时间坐标轴改变时间时受影响
      this.renderTips(barIndex)
      this.drawIndicatorLine(barIndex)
      if (this.showDetails) this.renderDetails(barIndex)
      this.renderMarkerTooltip(mouseX, mouseY)
    })
    
    this.overlayCanvas.addEventListener('mouseleave', event => {
      this.renderTips() // 清除tips
      this.renderDetails() // 清除details
      this.drawIndicatorLine() // 清除指示线
      this.hideMarkerTooltip()
    })

    this.overlayCanvas.addEventListener('touchmove', event => {
      if (!this.stock?.data?.length) return
      const touches = event.touches
      const touchX = touches[0].clientX
      const touchY = touches[0].clientY
      const rect = this.overlayCanvas.getBoundingClientRect()
      const mouseX = touchX - rect.left
      const mouseY = touchY - rect.top
      event.preventDefault()
      event.stopPropagation()
      let barIndex = Math.floor((mouseX + this.leftPadding) / (this.barWidth + this.barGap))
      if (mouseY > this.overlayCanvas.height - 10) barIndex = -1 // 避免在点击时间坐标轴改变时间时受影响
      this.renderTips(barIndex)
      this.drawIndicatorLine(barIndex)
      if (this.showDetails) this.renderDetails(barIndex)
    })
    
    this.overlayCanvas.addEventListener('touchend', event => {
      this.renderTips() // 清除tips
      this.renderDetails() // 清除details
      this.drawIndicatorLine() // 清除指示线
    })

    document.addEventListener('keydown', event => {
      if (document.body != document.activeElement) return

      // update
      const rect = this.shadowRoot.querySelector('.container').getBoundingClientRect()
      if (rect.x >= window.innerWidth) return

      if (!this.stock) return
      let {code, time, type} = this.stock
      switch (event.key) {
        case "ArrowUp":
          event.preventDefault()
          if (this.limit > 20) this.limit -= 5
          this.drawChart()
          break
        case "ArrowDown":
          event.preventDefault()
          if (this.limit < 1000) this.limit += 5
          this.drawChart()
          break
        case "ArrowLeft":
          event.preventDefault()
          time = this.helper.goto({time, direction: 'prev'})
          this.setData({code, time, type}, true)
          break
        case "ArrowRight":
          event.preventDefault()
          time = this.helper.goto({time, direction: 'next'})
          this.setData({code, time, type}, true)
          break
      }
    })
  }

  disconnectedCallback() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
    }
  }
}

MyComponent.prototype.init = function() {
  const container = this.shadowRoot.querySelector('.container')
  this.width = container.offsetWidth
  this.height = container.offsetHeight
  this.headHeight = 50
  this.footHeight = 50
  this.yAxisWidth = 50
  this.timeGridLines = 7
  this.priceGridLines = 5
  this.volumeGridLines = 2

  if (this.width < 600) {
    container.classList.add('small')
  } else {
    container.classList.remove('small')
  }
  this.shadowRoot.querySelector('.overlay').style.left = `${this.yAxisWidth}px`
  this.shadowRoot.querySelector('.overlay').style.right = `${this.yAxisWidth}px`

  this.canvas.width = this.width
  this.canvas.height = this.height
  this.overlayCanvas.width = this.width - this.yAxisWidth * 2
  this.overlayCanvas.height = this.height - this.headHeight - this.footHeight

  this.chartLeft = this.yAxisWidth
  this.chartTop = this.headHeight
  this.chartRight = this.width - this.yAxisWidth
  this.chartBottom = this.height - this.footHeight
  this.chartWidth = this.width - this.yAxisWidth * 2
  this.priceHeight = (this.height - this.headHeight - this.footHeight) * 0.67
  this.volumeTop = this.headHeight + this.priceHeight
  this.volumeHeight = (this.height - this.headHeight - this.footHeight) * 0.33
}

MyComponent.prototype.drawGrids = function() {
  this.ctx.beginPath()
  this.ctx.moveTo(this.chartLeft, this.chartTop)
  this.ctx.lineTo(this.chartRight, this.chartTop)
  this.ctx.lineTo(this.chartRight, this.chartBottom - 1)
  this.ctx.lineTo(this.chartLeft, this.chartBottom - 1)
  this.ctx.lineTo(this.chartLeft, this.chartTop)
  this.ctx.strokeStyle = '#999'
  this.ctx.setLineDash([])
  this.ctx.lineWidth = 0.5
  this.ctx.stroke()

  this.ctx.beginPath()
  this.ctx.moveTo(this.chartLeft, this.volumeTop)
  this.ctx.lineTo(this.chartRight, this.volumeTop)
  this.ctx.strokeStyle = '#999'
  this.ctx.stroke()
  
  this.ctx.beginPath()
  for (let i = 0; i < this.priceGridLines; i++) {
    const y = (i + 1) * this.priceHeight / (this.priceGridLines + 1) + this.chartTop
    this.ctx.moveTo(this.chartLeft, y)
    this.ctx.lineTo(this.chartRight, y)
  }
  for (let i = 0; i < this.volumeGridLines; i++) {
    const y = (i + 1) * this.volumeHeight / (this.volumeGridLines + 1) + this.volumeTop
    this.ctx.moveTo(this.chartLeft, y)
    this.ctx.lineTo(this.chartRight, y)
  }
  this.ctx.strokeStyle = '#ccc'
  this.ctx.setLineDash([3, 2])
  this.ctx.lineWidth = 0.5
  this.ctx.stroke()

  if (this.stock?.type === 'min') {
    this.drawTimeGrids_mlines(this.stock)
  } else {
    this.drawTimeGrids_klines(this.stock)
  }
}

MyComponent.prototype.drawTimeGrids_klines = function(stock) {
  this.ctx.save()
  this.ctx.beginPath()
  for (let i = 0; i < this.timeGridLines; i++) {
    const x = (i + 1) * this.chartWidth / (this.timeGridLines + 1)
    this.ctx.moveTo(this.chartLeft + x, this.chartTop)
    this.ctx.lineTo(this.chartLeft + x, this.chartBottom)
  }
  this.ctx.lineWidth = 0.5
  this.ctx.setLineDash([3, 2])
  this.ctx.strokeStyle = '#ccc'
  this.ctx.stroke()
  this.ctx.restore()
}

MyComponent.prototype.drawTimeGrids_mlines = function(stock) {
  const ticks = this.helper.getMLineVLines(stock)
  this.ctx.save()
  this.ctx.beginPath()
  for (const i in ticks) {
    if (i == 0 || i == ticks.length - 1) continue
    const x = ticks[i].x / ticks[ticks.length - 1].x * this.chartWidth
    this.ctx.moveTo(this.chartLeft + x, this.chartTop)
    this.ctx.lineTo(this.chartLeft + x, this.chartBottom)
  }
  this.ctx.lineWidth = 0.5
  this.ctx.setLineDash([3, 2])
  this.ctx.strokeStyle = '#ccc'
  this.ctx.stroke()
  this.ctx.restore()
}

MyComponent.prototype.drawHeads = function(stock) {
  this.clickableTexts = []
  this.drawLabels()
  this.drawTypes()
}

MyComponent.prototype.drawLabels = function() {
  const {code, name, time} = this.stock
  const price = this.stock.data.length ? this.stock.data.at(-1).close.toFixed(2).replace(/\.00$/, '') : ''
  const rise = this.stock.data.length > 1 ? (this.stock.data.at(-1).close - this.stock.data.at(-2).close).toFixed(2).replace(/\.00$/, '') : ''
  const labels = {code, name: name || code, time, price, rise}

  let x = this.chartLeft + 3
  let y = 30
  this.ctx.save()
  this.ctx.font = '12px sans-serif'
  for (const key in labels) {
    const text = labels[key]
    this.ctx.fillText(text, x, y)
    const width = this.ctx.measureText(text).width + 8
    this.clickableTexts.push({type: key, value: text, x, y, width})
    x += width
  }
  this.ctx.restore()
}

MyComponent.prototype.drawTypes = function() {
  const types = ['Min', 'M1', 'M5', 'M15', 'M30', 'M60', 'DAY'].reverse()
  let x = this.chartRight - 3
  let y = 30
  this.ctx.save()
  this.ctx.font = '12px sans-serif'
  for (const type of types) {
    const text = type.toLocaleLowerCase()
    const width = this.ctx.measureText(text).width
    this.ctx.fillStyle = this.stock.type === text ? '#f33' : '#000'
    this.ctx.fillText(type, x - width, y)
    this.clickableTexts.push({type: 'type', value: text, x: x - 40, y, width: 40})
    x -= 40
  }
  this.ctx.restore()
}

MyComponent.prototype.drawPriceAxis_klines = function() {
  let maxPrice = this.drawData[0].high
  let minPrice = this.drawData[0].low
  for (const d of this.drawData) {
    if (maxPrice < d.high) maxPrice = d.high
    if (maxPrice < d.ma5) maxPrice = d.ma5
    if (maxPrice < d.ma10) maxPrice = d.ma10
    if (maxPrice < d.ma20) maxPrice = d.ma20
    if (maxPrice < d.ma60) maxPrice = d.ma60
    if (minPrice > d.low) minPrice = d.low
    if (minPrice > d.ma5) minPrice = d.ma5
    if (minPrice > d.ma10) minPrice = d.ma10
    if (minPrice > d.ma20) minPrice = d.ma20
    if (minPrice > d.ma60) minPrice = d.ma60
  }
  maxPrice += (maxPrice - minPrice) * 0.1
  minPrice -= (maxPrice - minPrice) * 0.1
  const priceRange = maxPrice - minPrice
  this.maxPrice = maxPrice
  this.minPrice = minPrice
  this.priceRange = priceRange

  this.ctx.save()
  this.ctx.fillStyle = '#333'
  this.ctx.font = '9px sans-serif'
  for (let i = 1; i <= this.priceGridLines + 1; i++) {
    let value= (minPrice + i * priceRange / (this.priceGridLines + 1))
    if (value >= 1000) {
      value = value.toFixed()
    } else {
      value = value.toFixed(2)
    }
    const textWidth = this.ctx.measureText(value).width
    const x1 = this.chartLeft - textWidth - 5
    const x2 = this.chartRight + 5
    const y = this.priceHeight - i * this.priceHeight / (this.priceGridLines + 1) + this.chartTop + 12
    this.ctx.fillText(value, x1, y)
    this.ctx.fillText(value, x2, y)
  }
  this.ctx.restore()
}

MyComponent.prototype.drawPriceAxis_mlines = function() {
  let maxDiff = 0
  let preSettlement = this.stock.preSettlement
  for (const d of this.drawData) {
    const diff = Math.abs(d.close - preSettlement)
    if (maxDiff < diff) maxDiff = diff
  }
  // 最大差价放大1.1倍后如果超过涨停板则不放大1.1倍
  maxDiff = maxDiff * 1.1 > preSettlement * 0.1 ? maxDiff : maxDiff * 1.1
  const maxRate = maxDiff / preSettlement * 100
  const minRate = -maxDiff / preSettlement * 100
  const maxPrice = preSettlement + maxDiff
  const minPrice = preSettlement - maxDiff
  const priceRange = maxPrice - minPrice
  const rateRange = maxRate - minRate
  this.minPrice = minPrice
  this.maxPrice = maxPrice
  this.priceRange = priceRange

  this.ctx.save()
  this.ctx.fillStyle = '#333'
  this.ctx.font = '10px sans-serif'
  for (let i = 0; i <= this.priceGridLines + 1; i++) {
    let value= (minPrice + i * priceRange / (this.priceGridLines + 1))
    if (value >= 1000) {
      value = value.toFixed()
    } else {
      value = value.toFixed(2)
    }
    let rate = (minRate + i * rateRange / (this.priceGridLines + 1))
    rate = Math.abs(rate)
    if (rate >= 10) {
      rate = rate.toFixed(1) + '%'
    } else {
      rate = rate.toFixed(2) + '%'
    }
    const textWidth = this.ctx.measureText(value).width
    const x1 = this.chartLeft -  textWidth - 5
    const x2 = this.chartRight + 5
    let y = this.priceHeight - i * this.priceHeight / (this.priceGridLines + 1) + this.chartTop
    if (i == this.priceGridLines + 1) y += 10
    this.ctx.fillText(value, x1, y)
    this.ctx.fillText(rate, x2, y)
  }
  this.ctx.restore()
}

MyComponent.prototype.drawVolumeAxis = function() {
  let maxVolume = 0
  for (const d of this.drawData) {
    if (maxVolume < d.volume) maxVolume = d.volume
    if (maxVolume < d.ma5_v) maxVolume = d.ma5_v
    if (maxVolume < d.ma10_v) maxVolume = d.ma10_v
  }
  maxVolume *= 1.1
  this.maxVolume = maxVolume

  function format(value) {
    if (value >= 1000000) {
      return (value / 1000000).toFixed() + 'M'
    } else if (value >= 10000) {
      return (value / 1000).toFixed() + 'K'
    } else {
      return value.toFixed()
    }
  }

  this.ctx.save()
  this.ctx.fillStyle = '#333'
  this.ctx.font = '10px sans-serif'
  for (let i = 0; i <= this.volumeGridLines; i++) {
    const value= format(i * maxVolume / (this.volumeGridLines + 1))
    const textWidth = this.ctx.measureText(value).width
    const x1 = this.chartLeft - textWidth - 5
    const x2 = this.chartRight + 5
    const y = this.volumeHeight - i * this.volumeHeight / (this.volumeGridLines + 1) + this.volumeTop
    this.ctx.fillText(value, x1, y)
    this.ctx.fillText(value, x2, y)
  }
  this.ctx.restore()
}

MyComponent.prototype.drawTimeAaxis_klines = function() {
  const times = []
  const data = this.drawData
  for (let i = 0; i < this.timeGridLines + 2; i++) {
    let index = i * Math.floor((this.barCount + 1) / 8)
    if (index >= data.length) index = data.length
    if (index <= data.length) {
      times[i] = data[index ? index - 1 : 0].time
    }
  }
  this.ctx.save()
  this.ctx.fillStyle = '#333'
  this.ctx.font = '11px sans-serif'
  for (const i in times) {
    let time = times[i]
    if (/^\d{4}-\d{2}-\d{2}$/.test(time)) {
      time = time.substring(5, 10)
    } else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}){0,1}$/.test(time)) {
      time = time.substring(5, 16)
    }
    const textWidth = this.ctx.measureText(time).width
    let x = this.chartLeft + i * this.chartWidth / 8
    if (i > 0 && i < 8) x -= textWidth / 2
    if (i == 0) x += 0
    if (i == 8) x -= textWidth
    let y = this.volumeTop + this.volumeHeight + 20
    this.ctx.fillText(time, x, y)
  }
  this.ctx.restore()
}

MyComponent.prototype.drawTimeAaxis_mlines = function() {
  this.ctx.save()
  this.ctx.fillStyle = '#333'
  this.ctx.font = '11px sans-serif'
  const ticks = this.helper.getMLineVLines(this.stock)
  for (const i in ticks) {
    const time = ticks[i].time
    const textWidth = this.ctx.measureText(time).width
    let x = this.chartLeft + ticks[i].x / ticks[ticks.length - 1].x * this.chartWidth
    let y = this.volumeTop + this.volumeHeight + 20
    if (i == ticks.length - 1) x -= textWidth
    this.ctx.fillText(time, x, y)
  }
  this.ctx.restore()
}

MyComponent.prototype.drawCandle = function() {
  this.ctx.save()
  this.drawData.forEach((item, index) => {
    const x = index * (this.barWidth + this.barGap) + this.chartLeft + this.leftPadding + this.barWidth / 2
    const high = this.priceHeight - (item.high - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    const low = this.priceHeight - (item.low - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    const open = this.priceHeight - (item.open - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    const close = this.priceHeight - (item.close - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    this.ctx.beginPath()
    this.ctx.moveTo(x, high)
    this.ctx.lineTo(x, low)
    this.ctx.strokeStyle = close >= open ? 'green' : 'red'
    this.ctx.setLineDash([])
    this.ctx.lineWidth = 0.5
    this.ctx.stroke()
    const rectY = Math.min(open, close)
    const rectHeight = Math.abs(open - close) < 1 ? 1 : Math.abs(open - close)
    this.ctx.fillStyle = close >= open ? 'green' : 'red'
    this.ctx.fillRect(x - this.barWidth / 2, rectY, this.barWidth, rectHeight)
  })
  this.ctx.restore()
  const ma5 = this.drawData.map(d => d.ma5)
  this.drawMALine(ma5, '#E67E22', 1.2)
  const ma10 = this.drawData.map(d => d.ma10)
  this.drawMALine(ma10, '#3498DB', 1.0)
  const ma20 = this.drawData.map(d => d.ma20)
  this.drawMALine(ma20, '#9B59B6', 0.80)
  const ma30 = this.drawData.map(d => d.ma30)
  this.drawMALine(ma30, '#8E5B3A', 0.60)
  const ma60 = this.drawData.map(d => d.ma60)
  this.drawMALine(ma60, '#34495E', 0.40)
}

MyComponent.prototype.drawMLine = function() {
  this.ctx.save()
  this.ctx.beginPath()
  this.drawData.forEach((item, index) => {
    const x = index * (this.barWidth + this.barGap) + this.chartLeft + this.barWidth / 2
    const y = this.priceHeight - (item.close - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    if (index === 0) {
      this.ctx.arc(x, y, 0.5, 0, 2 * Math.PI)
      this.ctx.fill()
    } else {
      this.ctx.lineTo(x, y)
    }
  })
  this.ctx.setLineDash([])
  this.ctx.lineWidth = 0.5
  this.ctx.strokeStyle = 'red'
  this.ctx.stroke()

  this.ctx.beginPath()
  this.ctx.moveTo(this.chartLeft, this.chartTop + this.priceHeight / 2)
  this.ctx.lineTo(this.chartRight, this.chartTop + this.priceHeight / 2)
  this.ctx.strokeStyle = '#999'
  this.ctx.setLineWidth = 0.5
  this.ctx.setLineDash([3, 2])
  this.ctx.stroke()
  this.ctx.restore()
}

MyComponent.prototype.drawAveragePrice = function() {
  this.ctx.save()
  this.ctx.beginPath()
  this.drawData.forEach((item, index) => {
    const x = index * (this.barWidth + this.barGap) + this.chartLeft + this.barWidth / 2
    const y = this.priceHeight - (item.averagePrice - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    if (index === 0) {
      this.ctx.arc(x, y, 0.5, 0, 2 * Math.PI)
      this.ctx.fill()
    } else {
      this.ctx.lineTo(x, y)
    }
  })
  this.ctx.setLineDash([])
  this.ctx.lineWidth = 0.5
  this.ctx.strokeStyle = '#ffa500'
  this.ctx.stroke()
}

MyComponent.prototype.drawVolume = function() {
  this.ctx.save()
  this.drawData.forEach((item, index) => {
    const x = index * (this.barWidth + this.barGap) + this.chartLeft + this.leftPadding
    const y = (1 - item.volume / this.maxVolume) * this.volumeHeight + this.volumeTop
    this.ctx.fillStyle = 'green'
    this.ctx.fillRect(x, y, this.barWidth, this.volumeTop + this.volumeHeight - y)
  })
  this.ctx.restore()
  const ma5_v = this.drawData.map(d => d.ma5_v)
  this.drawVolumeMALine(ma5_v, '#ff0000')
  const ma10_v = this.drawData.map(d => d.ma10_v)
  this.drawVolumeMALine(ma10_v, '#3366ff')
}

MyComponent.prototype.drawMALine = function(data, color='blue', lineWidth=0.5) {
  this.ctx.save()
  this.ctx.beginPath()
  data.forEach((value, index) => {
    const x = index * (this.barWidth + this.barGap) + this.barWidth / 2 + this.chartLeft + this.leftPadding
    const y = this.priceHeight - (value - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop
    if (index === 0) {
      this.ctx.moveTo(x, y)
    } else {
      this.ctx.lineTo(x, y)
    }
  })
  this.ctx.setLineDash([])
  this.ctx.lineWidth = lineWidth
  this.ctx.strokeStyle = color
  this.ctx.stroke()
  this.ctx.restore()
}

MyComponent.prototype.drawVolumeMALine = function(data, color='blue', lineWidth=0.5) {
  this.ctx.save()
  this.ctx.beginPath()
  data.forEach((value, index) => {
    const x = index * (this.barWidth + this.barGap) + this.barWidth / 2 + this.chartLeft + this.leftPadding
    const y = this.volumeHeight - value / this.maxVolume * this.volumeHeight + this.volumeTop
    if (index === 0) {
      this.ctx.moveTo(x, y)
    } else {
      this.ctx.lineTo(x, y)
    }
  })
  this.ctx.setLineDash([])
  this.ctx.lineWidth = lineWidth
  this.ctx.strokeStyle = color
  this.ctx.stroke()
  this.ctx.restore()
}

MyComponent.prototype.drawHoldings = function() {
  const holdings = this.drawData.map(d => d.holdings)
  let minHoldings = holdings[0]
  let maxHoldings = holdings[0]
  for (const i in holdings) {
    if (minHoldings > holdings[i]) minHoldings = holdings[i]
    if (maxHoldings < holdings[i]) maxHoldings = holdings[i]
  }
  minHoldings *= 0.98
  maxHoldings *= 1.02
  
  this.ctx.save()
  this.ctx.beginPath()
  holdings.forEach((value, index) => {
    const x = index * (this.barWidth + this.barGap) + this.barWidth / 2 + this.chartLeft + this.leftPadding
    const y = this.volumeHeight - (value - minHoldings) / (maxHoldings - minHoldings) * this.volumeHeight + this.volumeTop
    if (index === 0) {
      this.ctx.moveTo(x, y)
    } else {
      this.ctx.lineTo(x, y)
    }
  })
  this.ctx.setLineDash([])
  this.ctx.lineWidth = 0.5
  this.ctx.strokeStyle = '#ffa500'
  this.ctx.stroke()
  this.ctx.restore()
}

MyComponent.prototype.drawIndicatorLine = function(index) {
  this.overlayCanvasCtx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height)
  if (index >= 0 && index < this.drawData.length) {
    this.overlayCanvasCtx.beginPath()
    const x = index * (this.barWidth + this.barGap) + this.leftPadding + this.barWidth / 2
    this.overlayCanvasCtx.moveTo(x, 0)
    this.overlayCanvasCtx.lineTo(x, this.overlayCanvas.height)
    this.overlayCanvasCtx.lineWidth = 0.5
    this.overlayCanvasCtx.setLineDash([3, 2])
    this.overlayCanvasCtx.strokeStyle = '#ff3333'
    this.overlayCanvasCtx.stroke()
  }
}

MyComponent.prototype.renderTips = function(index) {
  if (!this.drawData?.length) return
  const tips = this.shadowRoot.querySelector('.tips')
  tips.style.display = 'none'
  const data = this.drawData
  if (index >= 0 && index < data.length) {
    let {time, close, volume} = data[index]
    let rise = index > 0 ? close - data[index - 1].close : 0
    close = close.toFixed(2).replace(/\.00$/, '')
    volume = volume.toFixed(2).replace(/\.00$/, '')
    rise = rise.toFixed(2).replace(/\.00$/, '')

    tips.style.display = 'flex'
    tips.querySelector('.tip-time').innerHTML = time
    tips.querySelector('.tip-close').innerHTML = close
    tips.querySelector('.tip-volume').innerHTML = volume
    tips.querySelector('.tip-rise').innerHTML = `${rise}`
  }
}

MyComponent.prototype.renderDetails = function(index) {
  if (!this.drawData?.length || this.stock?.type === 'min') return
  const details = this.shadowRoot.querySelector('.details')
  details.style.display = 'none'
  if (index === undefined) return
  if (index >= 0 && index < this.drawData.length) {
    const htmls = []
    let {open, high, low, close, volume, ma5, ma10, ma20, ma60, ma5_v, ma10_v} = this.drawData[index]
    volume = volume ? (volume / 10000).toFixed() : ''
    ma5_v = ma5_v ? (ma5_v / 10000).toFixed() : ''
    ma10_v = ma10_v ? (ma10_v / 10000).toFixed() : ''
    const ma5_60 = ma5 && ma60 && (ma5 / ma60 - 1).toFixed(2) || ''
    htmls.push(`<div class="detail"><div class="detail-label">open:</div><div class="detail-value">${open}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">high:</div><div class="detail-value">${high}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">low:</div><div class="detail-value">${low}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">close:</div><div class="detail-value">${close}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">ma5:</div><div class="detail-value">${ma5 || ''}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">ma10:</div><div class="detail-value">${ma10 || ''}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">ma20:</div><div class="detail-value">${ma20 || ''}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">ma60:</div><div class="detail-value">${ma60 || ''}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">vol:</div><div class="detail-value">${volume}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">vma5:</div><div class="detail-value">${ma5_v}</div></div>`)
    htmls.push(`<div class="detail"><div class="detail-label">vma10:</div><div class="detail-value">${ma10_v}</div></div>`)
    details.innerHTML = htmls.join('')
    details.style.display = 'block'
    if (index > this.barCount * 0.6) {
      details.style.right = 'auto'
      details.style.left = `${this.yAxisWidth + 1}px`
    } else {
      details.style.left = 'auto'
      details.style.right = `${this.yAxisWidth + 1}px`
    }
  }
}

MyComponent.prototype.drawMarkers = async function () {
  this.markerRenderPoints = []
  if (!this.stock.markers?.length) return
  if (!this.drawData.length) return
  this.ctx.save()
  for (const marker of this.stock.markers) {
    const time = marker.time
    const text = marker.text || '↓'
    let index = -1
    for (const i in this.drawData) {
      if (this.stock.type === 'day') {
        if (this.drawData[i].time === time.split(' ')[0]) {
          index = i
          break
        }
      } else {
        if (time === this.drawData[i].time || i > 0 && time < this.drawData[i].time && time > this.drawData[i-1].time) {
          index = i
          break
        }
      }
    }
    if (index < 0) continue
    const x = index * (this.barWidth + this.barGap) + this.chartLeft + this.leftPadding + this.barWidth / 2
    const priceBar = this.drawData[index]
    const position = marker.position || 'above'
    let y
    if (position === 'below') {
      y = this.priceHeight - (priceBar.low - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop + 18
      if (y > this.volumeTop - 4) y = this.volumeTop - 4
    } else {
      y = this.priceHeight - (priceBar.high - this.minPrice) / this.priceRange * this.priceHeight + this.chartTop - 10
      if (y < this.headHeight + 12) y = this.headHeight + 12
    }
    if (text) {
      this.ctx.fillStyle = marker.color || '#333'
      this.ctx.textAlign = 'center'
      this.ctx.font = '27px sans-serif'
      this.ctx.fillText(text, x, y)
      this.markerRenderPoints.push({
        x: x - this.yAxisWidth,
        y: y - this.headHeight,
        marker,
      })
    }
  }
  this.ctx.restore()
}

MyComponent.prototype.renderMarkerTooltip = function(mouseX, mouseY) {
  const tooltip = this.shadowRoot.querySelector('.marker-tooltip')
  if (!this.markerRenderPoints?.length) {
    tooltip.style.display = 'none'
    return
  }
  let matched = null
  for (const point of this.markerRenderPoints) {
    if (Math.abs(mouseX - point.x) <= 12 && Math.abs(mouseY - point.y) <= 14) {
      matched = point
      break
    }
  }
  if (!matched) {
    tooltip.style.display = 'none'
    return
  }
  const label = matched.marker.tooltip || `${matched.marker.text || ''} ${matched.marker.time || ''}`.trim()
  tooltip.textContent = label
  const left = Math.min(mouseX + this.yAxisWidth + 10, this.width - tooltip.offsetWidth - 8)
  const top = Math.min(mouseY + this.headHeight + 10, this.height - this.footHeight - 50)
  tooltip.style.left = `${Math.max(8, left)}px`
  tooltip.style.top = `${Math.max(this.headHeight + 4, top)}px`
  tooltip.style.display = 'block'
}

MyComponent.prototype.hideMarkerTooltip = function() {
  const tooltip = this.shadowRoot.querySelector('.marker-tooltip')
  tooltip.style.display = 'none'
}

MyComponent.prototype.drawChart = function() {
  this.ctx.save()
  this.ctx.fillStyle = '#fff'
  this.ctx.clearRect(0, 0, this.width, this.height)
  this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
  this.ctx.restore()

  this.drawGrids()
  if (!this.stock) return
  this.drawHeads()
  if (!this.stock.data.length) return

  if (this.stock.type === 'min') {
    this.drawData = this.stock.data
    const tradeTimes = this.helper.getMLineTimes(this.stock)
    this.barCount = tradeTimes.length
    this.barGap = this.chartWidth / this.barCount * 1 / 3
    this.barWidth = this.chartWidth / this.barCount * 2 / 3
    this.leftPadding = 0
    this.drawPriceAxis_mlines()
    this.drawVolumeAxis()
    this.drawTimeAaxis_mlines()
    this.drawMLine()
    this.drawVolume()
    this.drawHoldings()
    this.drawAveragePrice()
    this.drawMarkers()
  } else {
    this.drawData = this.stock.data.slice(-this.limit)
    this.barCount = this.drawData.length
    this.barGap = this.chartWidth / (this.barCount + 1)* 1 / 3
    this.barWidth = this.chartWidth / (this.barCount + 1) * 2 / 3
    this.leftPadding = (this.barGap + this.barWidth) / 2
    this.drawPriceAxis_klines()
    this.drawVolumeAxis()
    this.drawTimeAaxis_klines()
    this.drawCandle()
    this.drawVolume()
    this.drawMarkers()
  }
}

// export setData({code, data, type, markers}, dispatchEvent=false)
MyComponent.prototype.setData = async function({code, time, type='m1', limit, markers}, dispatchEvent=false) {
  this.timestamp = Date.now()
  const origin = this.getAttribute('origin') || window.location.origin || 'http://localhost:3000'
  const response = await fetch(`${origin}/api/stock?code=${code}&time=${time}&type=${type}&t=${this.timestamp}`)
  const {data: stock, timestamp} = await response.json()
  if (timestamp < this.timestamp) return

  if (stock) {
    const markerPayload = markers ?? this.pendingMarkers ?? []
    this.pendingMarkers = markerPayload
    stock.markers = markerPayload
  }

  this.stock = stock
  this.limit = limit ? limit : this.limit || 120
  this.drawChart()
  if (dispatchEvent) {
    this.dispatchEvent(new CustomEvent('change', {detail: {code, time, type, limit, markers}}))
  }
}

MyComponent.prototype.setMarkers = function(markers = []) {
  this.pendingMarkers = markers || []
  if (this.stock) {
    this.stock.markers = this.pendingMarkers
    this.drawChart()
  }
}

MyComponent.prototype.helper = {
  getTradeTimeType: function(stock) {
    const code = stock.code
    const kind = code.replace(/\d{4}/, '')
    const kinds_1 = ['AP', 'CJ', 'PK', 'RS', 'SF', 'SM', 'UR', 'BB', 'FB', 'JD', 'LG', 'LH', 'EC', 'WR', 'LC', 'SI', 'PS']
    const kinds_2 = ['CF', 'CY', 'FG', 'MA', 'OI', 'PF', 'PR', 'PX', 'RM', 'SA', 'SH', 'SR', 'TA', 'A', 'B', 'C', 'CS', 'EB', 'EG', 'I', 'J', 'JM', 'L', 'M', 'P', 'PG', 'PP', 'RR', 'V', 'Y', 'BR', 'BU', 'FU', 'HC', 'LU', 'NR', 'RB', 'RU', 'SP']
    const kinds_3 = ['AL', 'AO', 'BC', 'CU', 'NI', 'PB', 'SN', 'SS', 'ZN']
    const kinds_4 = ['AG', 'AU', 'SC']
    if (kinds_1.includes(kind)) return 1
    else if (kinds_2.includes(kind)) return 2
    else if (kinds_3.includes(kind)) return 3
    else if (kinds_4.includes(kind)) return 4
  },

  getMLineTimes: function(stock) {
    const tradeTimeType = this.getTradeTimeType(stock)
    const date = stock.data[0].time.split(' ')[0]
    const spans = []
    if (tradeTimeType === 1) {
      spans.push({start: date + ' 09:01', end: date + ' 10:15'})
      spans.push({start: date + ' 10:31', end: date + ' 11:30'})
      spans.push({start: date + ' 13:31', end: date + ' 15:00'})
    } else if (tradeTimeType === 2) {
      spans.push({start: date + ' 21:01', end: date + ' 23:00'})
      spans.push({start: date + ' 09:01', end: date + ' 10:15'})
      spans.push({start: date + ' 10:31', end: date + ' 11:30'})
      spans.push({start: date + ' 13:31', end: date + ' 15:00'})
    } else if (tradeTimeType === 3) {
      spans.push({start: date + ' 21:01', end: date + ' 23:59'})
      spans.push({start: date + ' 00:00', end: date + ' 01:00'})
      spans.push({start: date + ' 09:01', end: date + ' 10:15'})
      spans.push({start: date + ' 10:31', end: date + ' 11:30'})
      spans.push({start: date + ' 13:31', end: date + ' 15:00'})
    } else if (tradeTimeType === 4) {
      spans.push({start: date + ' 21:01', end: date + ' 23:59'})
      spans.push({start: date + ' 00:00', end: date + ' 02:30'})
      spans.push({start: date + ' 09:01', end: date + ' 10:15'})
      spans.push({start: date + ' 10:31', end: date + ' 11:30'})
      spans.push({start: date + ' 13:31', end: date + ' 15:00'})
    }
    const times = []
    for (const span of spans) {
      let start = new Date(span.start)
      let end = new Date(span.end)
      while (start <= end) {
        times.push(start.Format('yyyy-MM-dd hh:mm'))
        start.setMinutes(start.getMinutes() + 1)
      }
    }
    return times
  },
  
  getMLineVLines(stock) {
    const tradeTimeType = this.getTradeTimeType(stock)
    let times = []
    let xs = []
    if (tradeTimeType === 1) {
      times = ['09:00', '09:30', '10:00', '10:30', '11:00', '13:30', '14:00', '14:30', '15:00']
      xs = [0, 30, 60, 75, 105, 135, 165, 195, 225]
    } else if (tradeTimeType === 2) {
      times = ['21:00', '21:30', '22:00', '22:30', '09:00', '09:30', '10:00', '10:30', '11:00', '13:30', '14:00', '14:30', '15:00']
      xs = [0, 30, 60, 90, 120, 150, 180, 195, 225, 255, 285, 315, 345]
    } else if (tradeTimeType === 3) {
      times = ['21:00', '21:30', '22:00', '22:30', '23:00', '23:30', '00:00', '00:30', '09:00', '09:30', '10:00', '10:30', '11:00', '13:30', '14:00', '14:30', '15:00']
      xs = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 315, 345, 375, 405, 435, 465]
    } else if (tradeTimeType === 4) {
      times = ['21:00', '21:30', '22:00', '22:30', '23:00', '23:30', '00:00', '00:30', '01:00', '01:30', '02:00', '09:00', '09:30', '10:00', '10:30', '11:00', '13:30', '14:00', '14:30', '15:00']
      xs = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360, 390, 405, 435, 465, 495, 525, 555]
    }
    const vlines = []
    for (const i in times) {
      vlines.push({x: xs[i], time: times[i]})
    }
    return vlines
  },

  goto({time, direction='next'}) {
    if (direction === 'prev') {
      time = new Date(time)
      time.setMinutes(time.getMinutes() - 1)
      time = new Date(time).Format('yyyy-MM-dd hh:mm')
      if (time.substring(11, 19) === '05:59') time = time.substring(0, 11) + '05:00'
    }
    else if (direction === 'next') {
      time = new Date(time)
      time.setMinutes(time.getMinutes() + 1)
      time = new Date(time).Format('yyyy-MM-dd hh:mm')
      if (time.substring(11, 19) === '06:01') time = time.substring(0, 11) + '07:00'
    }
    return time
  }
}

customElements.define('stock-chart', MyComponent);
