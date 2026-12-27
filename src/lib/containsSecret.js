export function containsSecret(content) {
  return /\b(?:sk-ant-[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9]{32,}|AIza[a-zA-Z0-9_-]{30,}|ctp[kw]_[a-f0-9]{48}|gh[pousr]_[A-Za-z0-9]{30,}|xox[abpr]-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(content)
    || /^\s*(?:[A-Z_]*(?:API_KEY|ACCESS_TOKEN|REFRESH_TOKEN|SECRET|SERVICE_ROLE_KEY)|PASSWORD)\s*[:=]\s*["']?(?!\$|<|your[-_ ]|os\.|process\.|None|false|true)[a-zA-Z0-9_+/.=-]{20,}/mi.test(content);
}
