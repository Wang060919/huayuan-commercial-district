param(
    [string]$PackPath = "",
    [switch]$CapturePreviews = $false
)

$ErrorActionPreference = "Stop"

$ColabDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = Split-Path -Parent $ColabDir
$WorkspaceRoot = Split-Path -Parent $ProjectDir
$ViewerDir = Join-Path $ProjectDir "漫游源码"
$BlenderExe = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"

if (-not (Test-Path $BlenderExe)) {
    throw "未找到 Blender 5.3：$BlenderExe"
}

if ([string]::IsNullOrWhiteSpace($PackPath)) {
    $Candidates = @(
        (Join-Path $ColabDir "colab_upgrade_pack.zip"),
        (Join-Path $HOME "Downloads\colab_upgrade_pack.zip")
    )
    foreach ($c in $Candidates) {
        if (Test-Path $c) {
            $PackPath = $c
            break
        }
    }
}

if ([string]::IsNullOrWhiteSpace($PackPath) -or -not (Test-Path $PackPath)) {
    throw "未找到 colab_upgrade_pack.zip。请将 Colab 下载的包放到 $ColabDir 或使用 -PackPath 指定路径。"
}

Write-Host "1/4 使用 Blender 5.3 合入 Colab 云端资源包: $PackPath" -ForegroundColor Cyan
$BakeReady = Join-Path $ColabDir "landmarks_bake_ready.blend"
$ApplyScript = Join-Path $ColabDir "apply_colab_upgrade.py"
& $BlenderExe -b $BakeReady --factory-startup --python-exit-code 1 -P $ApplyScript -- $PackPath $ProjectDir
if ($LASTEXITCODE -ne 0) { throw "Blender 合入失败" }

$GlbOut = Join-Path $ProjectDir "花园路商圈·Colab升级版.glb"
$ValidatorDir = Join-Path $WorkspaceRoot ".huayuan-production-1121\node_modules\gltf-validator"
if (Test-Path $ValidatorDir) {
    Write-Host "2/4 执行 Khronos glTF Validator 合规检查..." -ForegroundColor Cyan
    $ValScript = @"
const fs = require('node:fs');
const path = require('node:path');
const validator = require(process.argv[1]);
const data = fs.readFileSync(process.argv[2]);
validator.validateBytes(new Uint8Array(data)).then(r => {
  console.log('GLTF_VALIDATOR:', JSON.stringify(r.issues));
  if (r.issues.numErrors > 0) process.exit(1);
}).catch(e => { console.error(e); process.exit(1); });
"@
    node -e $ValScript $ValidatorDir $GlbOut
    if ($LASTEXITCODE -ne 0) { throw "glTF Validator 检查未通过" }
} else {
    Write-Host "2/4 跳过 glTF Validator（未找到本地包）" -ForegroundColor Yellow
}

$HtmlOut = Join-Path $ProjectDir "商圈漫游-Colab升级版.html"
Write-Host "3/4 构建单文件离线网页: $HtmlOut" -ForegroundColor Cyan
Push-Location $ViewerDir
try {
    node build.mjs $GlbOut $HtmlOut
    if ($LASTEXITCODE -ne 0) { throw "网页构建失败" }
} finally {
    Pop-Location
}

if ($CapturePreviews) {
    $PreviewDir = Join-Path $ColabDir "升级效果预览"
    New-Item -ItemType Directory -Force -Path $PreviewDir | Out-Null
    Write-Host "4/4 正在生成 4K 升级效果对比截图到 $PreviewDir ..." -ForegroundColor Cyan
    # Build temporary staging folder so screenshots.cjs can read 商圈漫游.html cleanly without modifying original.
    $StageDir = Join-Path $env:TEMP ("huayuan_preview_" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Force -Path $StageDir | Out-Null
    try {
        Copy-Item $HtmlOut (Join-Path $StageDir "商圈漫游.html")
        $env:NODE_PATH = Join-Path $WorkspaceRoot ".huayuan-production-1121\node_modules"
        if (-not $env:CHROME_BIN -and (Test-Path "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")) {
            $env:CHROME_BIN = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
        }
        node (Join-Path $ViewerDir "scripts\screenshots.cjs") $StageDir $PreviewDir 3840
    } finally {
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $StageDir
    }
} else {
    Write-Host "4/4 构建完成！双击打开：$HtmlOut" -ForegroundColor Green
}
