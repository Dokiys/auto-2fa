import type { Language } from "./language";

// Keep both translations on one typed key. Substitute dynamic values as text
// without interpreting any '$' or HTML contained in a user's label.
const messages = {
  language: ["Language", "语言"],
  auto: ["Follow Chrome", "跟随 Chrome"],
  languageFailed: [
    "Could not save the language setting.",
    "无法保存语言设置。",
  ],
  manual: ["Add manually", "手动添加"],
  add: ["Add", "添加"],
  scan: ["Scan QR", "扫码"],
  searchShort: ["Search by issuer or account", "搜索服务商或账号"],
  search: ["Search accounts, issuers, or sites", "搜索账号、服务商或网站"],
  noMatches: ["No matching accounts", "没有匹配的账号"],
  start: [
    "Add an account or import a standard backup to get started.",
    "添加账号或导入标准备份，开始使用。",
  ],
  copyFor: ["Copy code for $1", "复制 $1 的验证码"],
  copyTitle: ["Click to copy the code", "点击复制验证码"],
  remaining: ["Time left for this code", "验证码剩余时间"],
  accountCount: ["$1 accounts", "共 $1 个账号"],
  oneAccount: ["1 account", "共 1 个账号"],
  manage: ["Manage & back up", "管理与备份"],
  readFailed: [
    "Could not read local accounts. Check extension storage.",
    "读取账号失败，请检查扩展存储。",
  ],
  scanFailed: [
    "Cannot capture this page. Upload a QR image in Manage & back up.",
    "无法截取此页面，请在管理页上传二维码。",
  ],
  copied: ["Code copied", "已复制验证码"],
  copyFailed: [
    "Could not copy. Check clipboard access.",
    "复制失败，请检查剪贴板权限",
  ],
  orderFailed: [
    "Could not save the order. Try again.",
    "未能保存排序，请重试。",
  ],
  showQR: ["Show QR code for $1", "显示二维码 $1"],
  qrTitle: ["Show account QR code", "显示账号二维码"],
  drag: ["Drag to reorder", "拖动排序"],
  edit: ["Edit", "编辑"],
  editName: ["Edit $1", "编辑 $1"],
  qrHeading: ["Account QR code", "账号二维码"],
  closeQR: ["Close QR code", "关闭二维码"],
  qrFailed: [
    "Could not create the QR code. Check the account details and their length.",
    "无法生成二维码，请检查账号内容或长度。",
  ],
  qrCanvas: [
    "Account QR code for an authenticator",
    "供验证器扫描的账号二维码",
  ],
  qrWarning: [
    "This QR code contains your secret key. Scan it only with a trusted authenticator. Never share it or take a screenshot.",
    "二维码包含长期密钥。仅用可信的验证器扫描，请勿分享或截图。",
  ],
  qrNotFound: [
    "No TOTP QR code found. Select the area again or try another image.",
    "未识别到 TOTP 二维码，请重新框选或更换图片。",
  ],
  scanExpired: [
    "The screenshot expired. Scan the page again.",
    "截图已失效，请重新扫码。",
  ],
  upload: ["Choose QR image", "选择二维码图片"],
  drop: [
    "You can also drop or paste an image here",
    "也可以在这里拖入或粘贴图片",
  ],
  crop: ["Drag to select the QR code", "拖动框选二维码"],
  wholeImage: ["Scan entire image", "识别整张图片"],
  imageFailed: ["Could not read the image.", "无法读取图片"],
  scanPreview: ["Image to scan", "待识别的图片"],
  missing: ["This account no longer exists.", "该账号已不存在。"],
  readBackupFailed: [
    "Could not read this file. Choose a UTF-8 text backup.",
    "无法读取此文件，请选择 UTF-8 文本备份。",
  ],
  oversized: [
    "Import up to 4 MiB and 1,000 accounts at a time. Split larger backups between lines.",
    "每次最多导入 4 MiB、1,000 个账号。较大的备份请按整行分批导入。",
  ],
  needUri: ["Enter an OTPAuth URI first.", "请先输入 OTPAuth URI。"],
  invalidLine: [
    "Invalid TOTP record on line $1. Check the URI and secret key.",
    "第 $1 行记录无效，请检查 TOTP 地址及密钥。",
  ],
  invalidQR: [
    "This QR code contains an invalid TOTP record.",
    "二维码中的 TOTP 记录无效。",
  ],
  duplicate: [
    "This account already exists. No changes made.",
    "账号已存在，未重复添加。",
  ],
  qrAdded: [
    "Added $1. With site discovery on, select this account in a code field to link it.",
    "已添加 $1。开启新网站识别后，在验证码框选中账号即可绑定。",
  ],
  qrSaveFailed: [
    "Could not save this account. Check local storage.",
    "二维码保存失败，请检查本地存储。",
  ],
  permissionMissing: [
    "Site access denied. Allow access or clear the linked sites before saving.",
    "未获网站授权，请授权或清空绑定后再保存。",
  ],
  saved: ["Saved.", "已保存"],
  imported: [
    "Imported $1. Skipped $2 duplicates.",
    "已导入 $1 个账号，跳过 $2 个重复项。",
  ],
  importedOneSkipped: [
    "Imported $1. Skipped 1 duplicate.",
    "已导入 $1 个账号，跳过 1 个重复项。",
  ],
  sitesSaved: ["Site links updated.", "已更新网站绑定。"],
  saveFailed: [
    "Could not save. Check the name, Base32 key, period and HTTPS site without a path.",
    "保存失败，请检查名称、Base32 密钥、周期和网站地址（仅 HTTPS，不含路径）。",
  ],
  confirmDelete: [
    "Delete $1? Make sure you have a backup of the secret key.",
    "删除 $1？请确保你已备份密钥。",
  ],
  deleted: ["Deleted.", "已删除"],
  deleteFailed: ["Could not delete the account.", "删除失败。"],
  backup: ["Export standard backup", "导出标准备份"],
  backupType: ["Standard OTPAuth backup", "OTPAuth 标准备份"],
  backupTitle: ["Export an unencrypted backup?", "导出明文备份？"],
  backupWarning: [
    "This file contains unencrypted secret keys for all $1 accounts. Anyone with the file can generate your codes.",
    "将导出全部 $1 个账号的明文密钥。任何拿到文件的人都能生成你的验证码。",
  ],
  backupOne: [
    "This file contains the unencrypted secret key for 1 account. Anyone with the file can generate your codes.",
    "将导出 1 个账号的明文密钥。任何拿到文件的人都能生成你的验证码。",
  ],
  backupLocation: [
    "Choose a private, encrypted location outside synced folders. Delete any temporary copies after transfer.",
    "请选择不参与同步的加密存储位置，迁移完成后删除临时副本。",
  ],
  backupDownloads: [
    "This browser will download the file. Check that your Downloads folder is private and not synced. Move the file to encrypted storage and delete temporary copies.",
    "浏览器将下载此文件。请确认下载目录未共享或同步，随后将文件移至加密存储并删除临时副本。",
  ],
  backupExcludes: [
    "Standard OTPAuth text excludes site links. Link sites again after restoring.",
    "标准 OTPAuth 文本不含网站绑定，恢复后需重新绑定。",
  ],
  backupAccept: [
    "I understand the file contains unencrypted secret keys.",
    "我了解文件含有未加密的长期密钥。",
  ],
  backupConfirm: ["Export plaintext", "导出明文"],
  backupSaved: ["Backup saved. Keep it private.", "备份已保存，请妥善保管。"],
  backupStarted: [
    "Download requested. Check the destination and protect your file.",
    "已请求下载，请检查保存位置并妥善保管。",
  ],
  backupChanged: [
    "Your accounts changed. Review the updated list before exporting again.",
    "账号已变化，请核对更新后的列表再导出。",
  ],
  backupFailed: [
    "Could not write the backup. Check the destination and try again.",
    "备份写入失败，请检查保存位置后重试。",
  ],
  editAccount: ["Edit account", "编辑账号"],
  importTitle: ["Review import · $1", "确认添加 · $1 个账号"],
  issuer: ["Issuer", "服务商"],
  account: ["Account", "账号"],
  secret: ["Base32 secret key", "Base32 密钥"],
  sites: [
    "Linked sites (separate with spaces)",
    "绑定网站（多个地址用空格隔开）",
  ],
  siteHelp: [
    "Verify each HTTPS address. Leave blank to keep this account unlinked. Site discovery can suggest it on new sites.",
    "请核对 HTTPS 地址。留空可保持未绑定，开启新网站识别后可在新网站选择此账号。",
  ],
  advanced: ["Advanced settings", "高级设置"],
  algorithm: ["Algorithm", "算法"],
  digits: ["Digits", "位数"],
  period: ["Period (seconds)", "周期（秒）"],
  save: ["Save", "保存"],
  cancel: ["Cancel", "取消"],
  deleteAccount: ["Delete account", "删除账号"],
  importHeading: [
    "Add accounts or restore a standard backup",
    "添加账号或恢复标准备份",
  ],
  paste: [
    "Paste otpauth://totp/… entries, one per line",
    "粘贴 otpauth://totp/…，每行一条",
  ],
  preview: ["Preview import", "预览导入"],
  openBackup: ["Open standard backup", "打开标准备份"],
  localNotice: [
    "No master password. Anyone using this Chrome profile can use your codes and export your keys. Back up before uninstalling.",
    "仅在本机处理。没有主密码，使用此 Chrome 配置的人也能使用验证码并导出密钥。卸载前请备份。",
  ],
  localAccounts: ["Local accounts · $1", "本地账号 · $1"],
  clearSearch: ["Clear the search to reorder accounts.", "清空搜索后可排序"],
  reorder: [
    "Drag cards to reorder. Changes are saved automatically.",
    "拖动账号卡片调整顺序，松开后自动保存。",
  ],
  unlinked: ["No linked sites", "未绑定网站"],
  enable: ["Enable site discovery", "开启新网站识别"],
  enableHelp: [
    "Allows access to all HTTPS sites. If no account matches, select an unlinked one to link it and fill your code.",
    "允许访问所有 HTTPS 网站。无匹配时可选择未绑定账号，选中后绑定并填充。",
  ],
  denied: [
    "Discovery is off. You can still link individual sites in the editor.",
    "未开启，可在编辑中绑定网站。",
  ],
  enabled: [
    "Discovery is on. Check the domain before choosing an account.",
    "已开启新网站识别。请核对域名后再选择账号。",
  ],
  siteAccess: ["Site access", "网站访问权限"],
  globalOn: ["Discovery on · All HTTPS sites", "已开启识别 · 所有 HTTPS 网站"],
  disableHelp: [
    "Site discovery has access to all HTTPS sites. Turning it off keeps your links. Chrome may ask you to allow linked sites again.",
    "新网站识别可访问所有 HTTPS 网站。关闭后保留已有绑定，Chrome 可能需要你重新授权已绑定的网站。",
  ],
  disable: ["Turn off site discovery", "关闭新网站识别"],
  off: ["Turn off", "关闭"],
  disabled: [
    "Site discovery is off. Your site links have been kept.",
    "已关闭新网站识别，原有绑定已保留。",
  ],
  restoreHelp: [
    "Restore access only to these linked hosts, or edit accounts to allow individual sites.",
    "仅恢复下列网站的权限，也可在编辑账号时逐站授权。",
  ],
  restore: ["Allow linked sites", "恢复已绑定网站权限"],
  restored: ["Access restored for the listed sites.", "已恢复所列网站的权限。"],
  accessError: [
    "Check site access in Chrome and try again.",
    "操作失败，请检查 Chrome 网站权限。",
  ],
} satisfies Record<string, [string, string]>;
export type MessageKey = keyof typeof messages;
export function translate(
  language: Language,
  key: MessageKey,
  ...values: (string | number)[]
) {
  return messages[key][language === "en" ? 0 : 1].replace(/\$(\d+)/g, (_, i) =>
    String(values[Number(i) - 1] ?? ""),
  );
}
