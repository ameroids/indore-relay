import { useEffect, useRef, useState } from 'react'
import { APP_NAME } from '../config/appConfig'
import './SplashScreen.css'

const SPLASH_SEEN_KEY = 'indoreRelay:splashSeen'

const SCREEN_HTML =
  '<div class="relay-splash__ui"><span class="relay-splash__live">LIVE</span><div class="relay-splash__bars">' +
  '<i></i>'.repeat(7) +
  '</div><div class="relay-splash__bar"></div></div>'

const EASE = 'cubic-bezier(.76,0,.18,1)'

export default function SplashScreen({ onDone }) {
  const rootRef = useRef(null)
  const [miniMode] = useState(() => {
    try {
      return window.localStorage.getItem(SPLASH_SEEN_KEY) === '1'
    } catch {
      return false
    }
  })
  const [miniExiting, setMiniExiting] = useState(false)

  useEffect(() => {
    if (miniMode) {
      const exitTimer = setTimeout(() => setMiniExiting(true), 550)
      const doneTimer = setTimeout(() => onDone?.(), 850)
      return () => {
        clearTimeout(exitTimer)
        clearTimeout(doneTimer)
      }
    }

    try {
      window.localStorage.setItem(SPLASH_SEEN_KEY, '1')
    } catch {
      // ignore storage errors
    }

    const s = rootRef.current
    if (!s) return

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let timers = []
    const at = (ms, fn) => timers.push(setTimeout(fn, ms))
    const clear = () => {
      timers.forEach(clearTimeout)
      timers = []
    }

    let finished = false
    const end = () => {
      if (finished) return
      finished = true
      clear()
      s.getAnimations({ subtree: true }).forEach((a) => a.cancel())
      onDone?.()
    }

    const W = window.innerWidth
    const H = window.innerHeight
    const pw = Math.min(W * 0.82, 540)
    const ph = (pw * 9) / 16

    s.innerHTML = `<div class="relay-splash__v" id="relay-main" style="width:${Math.min(
      W * 0.86,
      440
    )}px;height:66px;border-radius:33px">${SCREEN_HTML}<div class="relay-splash__link"><span class="relay-splash__url"></span><span class="relay-splash__btn">▶</span></div></div><div class="relay-splash__title"><h1>${APP_NAME}</h1><p>LAZIMUL-FIRASH · MUMINEEN RELAY</p></div>`

    const main = s.querySelector('#relay-main')
    const url = s.querySelector('.relay-splash__url')
    const btn = s.querySelector('.relay-splash__btn')
    const title = s.querySelector('.relay-splash__title')
    const link = s.querySelector('.relay-splash__link')

    const to = (el, k, o) =>
      el.animate(k, { duration: 800, easing: EASE, fill: 'both', ...o })

    const text = 'youtube.com/live/your-stream'
    if (!still) {
      ;[...text].forEach((_, i) =>
        at(250 + i * 30, () => {
          url.textContent = text.slice(0, i + 1)
        })
      )
    }

    // 1: the pasted link turns into a player
    const open = () => {
      link.style.opacity = '0'
      to(main, [
        { width: main.style.width, height: '66px', borderRadius: '33px' },
        { width: `${pw}px`, height: `${ph}px`, borderRadius: '18px' }
      ])
      at(450, () => main.classList.add('is-on'))
    }

    // 2: the same player relays to a wall of screens, all in step
    const wall = () => {
      const cols = W > 700 ? 5 : 3
      const cw = W / cols
      const k = (cw * 0.88) / pw
      const ch = ph * k + cw * 0.12
      const rows = Math.ceil(H / ch / 2)

      for (let r = -rows; r <= rows; r++) {
        for (let c = -(cols >> 1); c <= cols >> 1; c++) {
          if (!r && !c) continue
          const v = document.createElement('div')
          v.className = 'relay-splash__v is-on'
          v.style.cssText = `width:${pw}px;height:${ph}px;border-radius:18px`
          v.innerHTML = SCREEN_HTML
          s.insertBefore(v, main)
          to(
            v,
            [
              { transform: `scale(${k})`, opacity: 0 },
              { opacity: 1, offset: 0.25 },
              { transform: `translate(${c * cw}px,${r * ch}px) scale(${k})`, opacity: 1 }
            ],
            { delay: (Math.abs(r) + Math.abs(c)) * 70 }
          )
        }
      }
      to(main, [{ transform: 'scale(1)' }, { transform: `scale(${k})` }])
    }

    const showName = () =>
      to(title, [{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }], {
        duration: 600
      })

    // 3: the centre screen grows into the app
    const leave = () => {
      to(title, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 })
      main.style.zIndex = '3'
      main.classList.remove('is-on')
      to(
        main,
        [
          { transform: getComputedStyle(main).transform, borderRadius: '18px' },
          {
            transform: `scale(${Math.max(W / pw, H / ph) * 1.05})`,
            borderRadius: '0px'
          }
        ],
        { duration: 850 }
      )
      to(s, [{ opacity: 1 }, { opacity: 0 }], { delay: 900, duration: 450 }).onfinish =
        end
    }

    const onClick = () => end()
    const onKeyDown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        end()
      }
    }

    s.addEventListener('click', onClick)
    s.addEventListener('keydown', onKeyDown)

    if (still) {
      url.textContent = text
      open()
      showName()
      at(2500, end)
    } else {
      at(1250, () => {
        btn.style.scale = '0.8'
      })
      at(1420, open)
      at(2900, wall)
      at(3900, showName)
      at(5600, leave)
    }

    return () => {
      clear()
      s.removeEventListener('click', onClick)
      s.removeEventListener('keydown', onKeyDown)
      s.getAnimations({ subtree: true }).forEach((a) => a.cancel())
    }
  }, [miniMode, onDone])

  if (miniMode) {
    return (
      <div
        className={`relay-mini-splash ${miniExiting ? 'relay-mini-splash--exit' : ''}`}
        role="status"
        aria-label={`Loading ${APP_NAME}`}
      >
        <div className="relay-mini-splash__card">
          <div className="relay-mini-splash__bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <span className="relay-mini-splash__title">{APP_NAME}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      ref={rootRef}
      className="relay-splash"
      role="button"
      tabIndex={0}
      aria-label="Intro: one video link reaches every screen. Select to skip."
    />
  )
}
