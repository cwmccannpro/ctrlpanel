// The same scene (a bull, a cape, a matador) drawn flat in the four looks. 270 × 480, the shape of a Short.
function Stick() {
  return (
    <>
      <rect width="270" height="480" fill="#f6f5f2" />
      <g fill="none" stroke="#17181b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 352 C80 348 190 356 252 350" />
        <circle cx="66" cy="196" r="19" />
        <path d="M51 183 L46 176 H86 L81 183" fill="#17181b" />
        <path d="M66 215 V288 M66 288 L48 350 M66 288 L86 350 M66 236 L108 222 M66 236 L42 262" />
        <path d="M170 292 L160 350 M186 300 L182 350 M228 296 L226 350 M242 286 L250 348 M250 250 C262 240 262 222 254 212" />
        <path d="M146 252 C158 226 180 218 196 230 C214 238 236 234 248 248 C256 266 252 288 240 300 H172 C154 296 142 276 146 252 Z" fill="#17181b" />
        <path d="M160 246 C142 246 128 262 126 282 L132 298 H146 C158 292 168 280 172 264 Z" fill="#17181b" />
        <path d="M150 248 C136 246 124 236 124 218 C132 228 144 232 158 234 Z M168 240 C160 230 158 216 166 204 C168 216 174 226 182 232 Z" fill="#fff" strokeWidth="4" />
        <path d="M143 268 L151 272 M134 291 h.1" stroke="#f6f5f2" strokeWidth="4" />
        <path d="M168 372 H206 M184 384 H232" strokeWidth="3" />
      </g>
      <path d="M106 220 C122 226 128 220 134 224 C128 248 132 268 122 290 C112 284 104 292 96 286 C104 264 100 242 106 220 Z" fill="#d23b30" stroke="#17181b" strokeWidth="5" strokeLinejoin="round" />
      <text x="135" y="92" textAnchor="middle" fontSize="29" fontWeight="800" fill="#17181b">Bulls can’t</text>
      <text x="135" y="126" textAnchor="middle" fontSize="29" fontWeight="800" fill="#17181b">see red</text>
    </>
  );
}
function Motion() {
  return (
    <>
      <rect width="270" height="480" fill="#e6a23c" />
      <circle cx="135" cy="292" r="104" fill="#16181d" />
      <path d="M72 226 C40 214 34 172 54 146 C56 184 80 200 110 208 Z M198 226 C230 214 236 172 216 146 C214 184 190 200 160 208 Z" fill="#fff" />
      <path d="M92 214 H178 L196 262 L164 356 H106 L74 262 Z" fill="#fff" />
      <path d="M98 262 L124 274 M172 262 L146 274" stroke="#16181d" strokeWidth="9" strokeLinecap="round" />
      <path d="M116 324 H154 L148 346 H122 Z" fill="#16181d" />
      <text x="135" y="92" textAnchor="middle" fontSize="64" fontWeight="800" letterSpacing="-2" fill="#16181d">RED?</text>
      <rect x="44" y="62" width="182" height="13" fill="#d23b30" transform="rotate(-6 135 68)" />
      <rect x="54" y="418" width="162" height="12" rx="6" fill="#16181d" opacity=".25" /><rect x="54" y="418" width="64" height="12" rx="6" fill="#16181d" />
    </>
  );
}
function Clay() {
  return (
    <>
      <rect width="270" height="480" fill="#8fc3bb" /><path d="M0 330 C70 316 200 320 270 332 V480 H0 Z" fill="#6fa89f" />
      <ellipse cx="180" cy="374" rx="78" ry="14" fill="#558b82" /><ellipse cx="62" cy="374" rx="36" ry="9" fill="#558b82" />
      <g fill="#5a3b2e"><rect x="128" y="318" width="24" height="56" rx="12" /><rect x="164" y="322" width="24" height="54" rx="12" /><rect x="212" y="316" width="24" height="58" rx="12" /></g>
      <ellipse cx="184" cy="286" rx="70" ry="52" fill="#75503f" /><ellipse cx="172" cy="264" rx="44" ry="22" fill="#8c6350" />
      <path d="M98 238 C84 226 84 208 96 200 C98 214 108 222 120 226 Z M150 226 C166 220 172 206 168 194 C158 200 146 206 138 220 Z" fill="#f3e6cf" />
      <ellipse cx="124" cy="258" rx="36" ry="34" fill="#75503f" /><ellipse cx="118" cy="276" rx="25" ry="17" fill="#d9a48b" />
      <g fill="#33221b"><circle cx="110" cy="250" r="4.5" /><circle cx="134" cy="250" r="4.5" /><ellipse cx="110" cy="276" rx="4" ry="5" /><ellipse cx="126" cy="276" rx="4" ry="5" /></g>
      <g><rect x="46" y="300" width="14" height="72" rx="7" fill="#2f4858" /><rect x="64" y="300" width="14" height="72" rx="7" fill="#2f4858" /><rect x="40" y="244" width="44" height="70" rx="20" fill="#f0b64f" /><circle cx="62" cy="222" r="23" fill="#eebf9f" /><path d="M36 210 C46 192 78 192 88 210 Z" fill="#33221b" /></g>
      <path d="M72 262 C88 256 94 268 100 262 C96 290 104 306 96 328 C86 320 76 330 66 322 C74 300 66 284 72 262 Z" fill="#cf4a3d" />
      <text x="135" y="92" textAnchor="middle" fontSize="27" fontWeight="800" fill="#fff">Is it the color?</text>
    </>
  );
}
function Book() {
  return (
    <>
      <rect width="270" height="480" fill="#24445c" /><circle cx="196" cy="128" r="42" fill="#f3d9a4" />
      <path d="M0 262 C50 214 96 238 142 222 C190 206 226 226 270 204 V480 H0 Z" fill="#33607a" />
      <path d="M0 326 C60 286 128 312 176 300 C214 290 246 296 270 288 V480 H0 Z" fill="#1c3447" />
      <path d="M150 300 C150 272 170 262 196 264 C224 262 246 272 248 298 L250 356 H238 L234 318 H200 L196 356 H184 L180 320 C166 320 156 314 150 300 Z" fill="#0f1f2c" />
      <path d="M166 268 C150 262 134 272 134 290 C136 304 150 308 164 300 Z M146 268 C136 262 134 250 140 242 C144 252 150 258 158 262 Z" fill="#0f1f2c" />
      <circle cx="147" cy="282" r="2.6" fill="#f3d9a4" />
      <path d="M62 276 L52 356 H84 L76 276 Z" fill="#0f1f2c" /><circle cx="69" cy="264" r="12" fill="#e9c39c" /><path d="M52 260 H86 L79 248 H59 Z" fill="#0f1f2c" />
      <path d="M76 286 C92 280 104 290 116 284 C110 304 114 318 106 334 C96 328 86 334 78 328 Z" fill="#c9493c" />
      <path d="M0 392 C40 372 60 404 100 388 C150 370 200 404 270 380 V480 H0 Z" fill="#132635" />
      <text x="135" y="440" textAnchor="middle" fontSize="21" fontWeight="600" fill="#f3e6cf">Once, a cape moved.</text>
    </>
  );
}
const ART = { stick: Stick, motion: Motion, clay: Clay, book: Book };

export default function StudioArt({ look, small = false }) {
  const Scene = ART[look];
  return (
    <svg className="lp-art" viewBox={small ? '0 130 270 270' : '0 0 270 480'} aria-hidden="true" preserveAspectRatio="xMidYMid slice"><Scene /></svg>
  );
}
