#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"
real_deploy=false
if [[ $# -gt 1 ]] || [[ $# -eq 1 && "$1" != '--yes' ]]; then
  printf '用法：bash _src/deploy.sh [--yes]\n' >&2
  exit 2
fi
if [[ $# -eq 1 ]]; then real_deploy=true; fi
trap 'status=$?; printf "部署中止：步骤失败（退出码 %s）；没有执行 --delete。\n" "$status" >&2; exit "$status"' ERR

server='root@35.208.116.7'
remote_root='/var/www/jijinGuzhi'
backup="/root/jijin-backups/$(date -u +%Y%m%d-%H%M%S)-predeploy"
excludes=(
  --exclude '.git/' --exclude '.gitignore'
  --exclude '.env' --exclude '.env.*'
  --exclude '_src/' --exclude 'tests/' --exclude 'output/'
  --exclude 'scripts/' --exclude 'GEMINI.md' --exclude 'README.md'
  --exclude 'extension/' --exclude 'mcp/'
  --exclude 'diagnostics/' --exclude 'deployment/'
  --exclude '.playwright-cli/' --exclude '.claude/'
  --exclude '*.backup*.html' --exclude '.DS_Store' --exclude '._*'
)

printf '[1/6] 检查生成结果\n'
node _src/build.mjs --check
printf '[2/6] 运行现有站点测试\n'
node --test tests/*.cjs

if [[ "$real_deploy" == false ]]; then
  printf '[3/6] dry run：不创建备份；正式部署将备份到 %s:%s/\n' "$server" "$backup"
  printf '[4/6] rsync dry run（远端只读，需要 SSH 连接）\n'
  RSYNC_RSH='ssh -o BatchMode=yes' rsync -rlt -c -v -n "${excludes[@]}" ./ "$server:$remote_root/"
  printf '[5/6] dry run：不上传，因此跳过上传后的逐文件 SHA-256 对比\n'
  printf '[6/6] dry run：跳过线上 HTTP 检查\n'
  printf '完成：本地构建检查、测试和 rsync dry run 通过；未修改服务器。正式部署：bash _src/deploy.sh --yes\n'
  exit 0
fi

printf '[3/7] 创建远端部署前备份：%s/\n' "$backup"
ssh -n -o BatchMode=yes "$server" "mkdir -p '$backup' && cp -a '$remote_root/.' '$backup/'"
printf '[4/7] 上传站点（保留远端额外文件）\n'
rsync_log="$(mktemp -t jijin-rsync)"
RSYNC_RSH='ssh -o BatchMode=yes' rsync -rlt -c -v "${excludes[@]}" ./ "$server:$remote_root/" | tee "$rsync_log"
printf '[5/7] 逐文件比较本地与远端 SHA-256\n'
node _src/lib/deploy-verify.mjs "$server" "$remote_root"
printf '[6/7] 检查线上状态码\n'
for url_path in /zh/ /en/ /en/learn/ /sitemap.xml; do
  code="$(curl -A 'Mozilla/5.0' -sS -o /dev/null -w '%{http_code}' "https://113688.xyz$url_path")"
  printf '%s → HTTP %s\n' "$url_path" "$code"
  if [[ "$code" != '200' ]]; then
    printf '部署中止：HTTP 检查未通过；备份：%s:%s/\n' "$server" "$backup" >&2
    exit 1
  fi
done
printf '[7/7] 通知 IndexNow（Bing 等）本次更新的页面\n'
node _src/lib/indexnow.mjs "$rsync_log" || printf 'IndexNow 通知失败，不影响部署结果\n'
rm -f "$rsync_log"
ssh -n -o BatchMode=yes "$server" "if [[ -x /usr/local/bin/refresh-fund-pages.py ]]; then /usr/local/bin/refresh-fund-pages.py; fi" || printf '远端基金净值刷新跳过，不影响部署结果\n'
ssh -n -o BatchMode=yes "$server" "find '$remote_root' -type f \( -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.json' -o -name '*.xml' -o -name '*.svg' \) ! -name '*.gz' -exec sh -c 'for f; do if [ ! -f \"\$f.gz\" ] || [ \"\$f\" -nt \"\$f.gz\" ]; then gzip -9 -c \"\$f\" > \"\$f.gz.tmp\" && mv \"\$f.gz.tmp\" \"\$f.gz\"; fi; done' _ {} +" || printf '远端静态 gzip 预压缩跳过，不影响部署结果\n'
printf '部署完成：生成结果一致、测试通过、上传文件 SHA-256 全部一致、4 个 URL 返回 200。备份：%s:%s/\n' "$server" "$backup"
