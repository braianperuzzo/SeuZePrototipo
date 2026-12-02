param(
    [Parameter(Mandatory)][string]$PastaLogs,
    [switch]$ColetarCsp
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$PastaLogs = [IO.Path]::GetFullPath($PastaLogs)
$v12Base = [IO.Path]::GetFullPath((Join-Path $PWD 'test-results'))
if ([IO.Path]::GetDirectoryName($PastaLogs) -ne $v12Base -or (Test-Path -LiteralPath $PastaLogs)) {
    throw 'Use uma pasta nova diretamente dentro de test-results.'
}
New-Item -ItemType Directory -Path $PastaLogs | Out-Null
$env:TZ = 'America/Sao_Paulo'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $env:LOCALAPPDATA 'ms-playwright'
$localUrl = 'http://127.0.0.1:8186/'
$kit = Join-Path $PWD 'SeuZeValidacaoV2'
$referencia = Join-Path $kit 'reference-build-v6.json'
$codigos = [ordered]@{}

function Ler-Git([string[]]$Argumentos) {
    $saida = & git @Argumentos
    $codigo = $LASTEXITCODE
    if ($codigo -ne 0) { throw "git $Argumentos retornou $codigo" }
    return $saida
}

function Registrar-Fontes([string]$Etapa) {
    Ler-Git @('rev-parse','HEAD','refs/remotes/origin/main') | Set-Content "$PastaLogs/git-refs-$Etapa.txt"
    Ler-Git @('status','--porcelain=v1','--branch','--untracked-files=all') | Set-Content "$PastaLogs/git-status-$Etapa.txt"
    Set-Content "$PastaLogs/git-indice-$Etapa.patch" -Value ([string]::Join([Environment]::NewLine, [string[]]@(Ler-Git @('diff','--cached','--binary')))) -Encoding utf8
    Set-Content "$PastaLogs/git-diff-$Etapa.patch" -Value ([string]::Join([Environment]::NewLine, [string[]]@(Ler-Git @('diff','HEAD','--binary')))) -Encoding utf8
    $arquivos = Ler-Git @('-c','core.quotePath=false','ls-files','--cached','--others','--exclude-standard','--','.gitattributes','.gitignore','public','tests','scripts','SeuZeValidacaoV2')
    $linhas = foreach ($relativo in ($arquivos | Sort-Object -Unique)) {
        $hash = Get-FileHash -LiteralPath $relativo -Algorithm SHA256 -ErrorAction Stop
        "$($hash.Hash.ToLowerInvariant())  $relativo"
    }
    $linhas | Set-Content "$PastaLogs/fontes-$Etapa-sha256.txt" -Encoding utf8
}

function Registrar-Node([string]$Nome, [string[]]$Argumentos) {
    $log = Join-Path $PastaLogs "$Nome.log"
    Write-Host "Executando $Nome. Log em $log"
    Get-Command node -CommandType Application -ErrorAction Stop | Out-Null
    # Windows PowerShell pode tratar stderr de um processo como ErrorRecord.
    $ErrorActionPreference = 'Continue'
    & node @Argumentos > $log 2>&1
    $codigo = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    $codigos[$Nome] = $codigo
    $codigos | ConvertTo-Json | Set-Content "$PastaLogs/codigos.json" -Encoding utf8
    Write-Host "$Nome terminou com codigo $codigo"
}

function Registrar-Zip([string[]]$Anteriores) {
    $anuncios = @(Select-String -LiteralPath "$PastaLogs/matriz.log" -Pattern '^ZIP para enviar no chat: (.+)$')
    if ($anuncios.Count -ne 1) { throw 'A matriz nao anunciou exatamente um ZIP. Preserve a pasta e o checkpoint.' }
    $zip = Get-Item -LiteralPath $anuncios[0].Matches[0].Groups[1].Value.Trim() -ErrorAction Stop
    if ($zip.DirectoryName -ne (Join-Path $kit 'resultados') -or $zip.Name -notmatch '^r-\d{17}-[0-9a-f]{4}\.zip$' -or $Anteriores -contains $zip.Name) {
        throw 'ZIP fora da rodada iniciada por este comando.'
    }
    $digest = Get-FileHash -LiteralPath $zip.FullName -Algorithm SHA256 -ErrorAction Stop
    "$($digest.Hash)  $($zip.FullName)" | Set-Content "$PastaLogs/zip-principal-sha256.txt" -Encoding utf8
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zip.FullName)
    try {
        function Ler-Entrada([string]$Nome) {
            $reader = [IO.StreamReader]::new($archive.GetEntry($Nome).Open())
            try { $reader.ReadToEnd() } finally { $reader.Dispose() }
        }
        $consolidado = (Ler-Entrada 'resultados.json') | ConvertFrom-Json
        if ($consolidado.runInfo.id -ne $zip.BaseName) { throw 'ID interno difere do ZIP anunciado.' }
        $hashes = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::Ordinal)
        foreach ($linha in ((Ler-Entrada 'inventario-sha256.txt') -split '\r?\n')) {
            if (-not $linha -or $linha.StartsWith('#')) { continue }
            if ($linha -notmatch '^([0-9a-f]{64})  (.+)$') { throw 'Linha de inventario invalida.' }
            $hashes.Add($Matches[2], $Matches[1])
        }
        $sha = [Security.Cryptography.SHA256]::Create()
        try {
            foreach ($entry in $archive.Entries) {
                if ($entry.FullName -ceq 'inventario-sha256.txt') { continue }
                $stream = $entry.Open()
                try { $valor = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
                finally { $stream.Dispose() }
                if ($hashes[$entry.FullName] -ne $valor) { throw "Hash divergente: $($entry.FullName)" }
                [void]$hashes.Remove($entry.FullName)
            }
            if ($hashes.Count -gt 0) { throw 'O ZIP perdeu entradas do inventario.' }
        } finally { $sha.Dispose() }
        $identidade = (Ler-Entrada 'publicacao.json') | ConvertFrom-Json
        $esperada = (Get-Content -LiteralPath $referencia -Raw -Encoding utf8 | ConvertFrom-Json).candidateId
        $resumo = [ordered]@{
            rodada = $zip.BaseName
            entradasZip = $archive.Entries.Count
            inventarioZip = 'conferido'
            candidatoEsperado = $esperada
            candidatoVerificado = $identidade.verifiedCandidateId
            corresponde = ($identidade.status -eq 'matched' -and $identidade.verifiedCandidateId -eq $esperada)
            resultados = $consolidado.summary
        }
        $resumo | ConvertTo-Json -Depth 5 | Set-Content "$PastaLogs/resumo-zip.json" -Encoding utf8
        if (-not $resumo.corresponde) { throw 'Identidade local da rodada insuficiente. Consulte publicacao.json no ZIP.' }
    } finally { $archive.Dispose() }
}

Start-Transcript -Path "$PastaLogs/execucao-local.txt" | Out-Null
try {
    Copy-Item -LiteralPath $referencia, '.\docs\consolidacao-v6-12.md' -Destination $PastaLogs
    $manual = Join-Path $PastaLogs 'manual'
    New-Item -ItemType Directory -Path $manual | Out-Null
    'Item,Data,URL,Aparelho,Sistema,Navegador,Tema,Dimensoes,TecnologiaAssistiva,Observacao,Resultado,Evidencia' | Set-Content "$manual/inspecao.csv" -Encoding utf8
    Registrar-Fontes 'antes'
    Registrar-Node 'node-versao' @('--version')
    Registrar-Node 'playwright-raiz' @('-p',"require('playwright/package.json').version")
    Push-Location $kit
    try { Registrar-Node 'playwright-kit' @('-p',"require('playwright/package.json').version") } finally { Pop-Location }
    $manifesto = Get-Content -LiteralPath $referencia -Raw -Encoding utf8 | ConvertFrom-Json
    $publicos = @(Get-ChildItem -LiteralPath public -Recurse -File -Force)
    if ($publicos.Count -ne $manifesto.files.Count) { throw 'Contagem publica difere da referencia V6.' }
    foreach ($file in $manifesto.files) {
        $hash = Get-FileHash -LiteralPath (Join-Path public $file.path) -Algorithm SHA256 -ErrorAction Stop
        if ($hash.Hash -ne $file.sha256) { throw "Candidato diferente em $($file.path). Confira tambem as terminacoes LF." }
    }
    $dominio = @(Get-ChildItem .\tests -File -Filter '*.test.js' | Sort-Object Name | ForEach-Object FullName)
    $navegadores = @(Get-ChildItem .\tests\browser -File -Filter '*.test.js' | Sort-Object Name | ForEach-Object FullName)
    Registrar-Node 'dominio' (@('--test') + $dominio)
    Registrar-Node 'navegadores' (@('--test') + $navegadores)
    Registrar-Node 'verificador' @('.\SeuZeValidacaoV2\verify.cjs')
    $anterior = '.\test-results\v6-11-20261201-222723\diagnostico-csp.json'
    if (-not $ColetarCsp -and (Test-Path -LiteralPath $anterior) -and
        (Get-FileHash -LiteralPath $anterior -ErrorAction Stop).Hash -eq '40B657FF38312BD5AFDD5B59679A19170ED505AE30A3F953A255B3BC97A62344') {
        Copy-Item -LiteralPath $anterior -Destination "$PastaLogs/diagnostico-csp-historico-v6-11.json"
    } else {
        Registrar-Node 'diagnostico-csp' @('.\SeuZeValidacaoV2\diagnostico-csp.cjs',$localUrl,"$PastaLogs/diagnostico-csp.json")
    }
    $pastaResultados = Join-Path $kit 'resultados'
    $anteriores = @()
    if (Test-Path -LiteralPath $pastaResultados) {
        $anteriores = @(Get-ChildItem -LiteralPath $pastaResultados -Filter '*.zip' -File | ForEach-Object Name)
    }
    Registrar-Node 'matriz' @('.\SeuZeValidacaoV2\run.cjs','--url',$localUrl,'--suite','completa','--browser','all','--headless','--skip-build','--local-build')
    Registrar-Node 'publicacao' @('.\SeuZeValidacaoV2\comparar-publicacao.cjs','https://zetech.pythonanywhere.com/',"$PastaLogs/publicacao")
    Registrar-Zip $anteriores
} finally {
    try {
        Registrar-Fontes 'depois'
        $alterados = foreach ($formato in 'fontes-{0}-sha256.txt','git-refs-{0}.txt','git-indice-{0}.patch','git-diff-{0}.patch','git-status-{0}.txt') {
            $antes = Join-Path $PastaLogs ($formato -f 'antes')
            $depois = Join-Path $PastaLogs ($formato -f 'depois')
            if ((Get-FileHash -LiteralPath $antes).Hash -ne (Get-FileHash -LiteralPath $depois).Hash) {
                $formato
                Compare-Object @(Get-Content -LiteralPath $antes) @(Get-Content -LiteralPath $depois) | Out-String -Width 4096
            }
        }
        if ($alterados) { $alterados | Set-Content "$PastaLogs/alteracoes.txt" -Encoding utf8; Write-Warning 'O checkpoint mudou. Analise alteracoes.txt.' }
        else { 'Fontes, HEAD, indice e estado Git estaveis.' | Set-Content "$PastaLogs/estabilidade.txt" }
    } finally {
        Stop-Transcript | Out-Null
        Compress-Archive -Path "$PastaLogs/*" -DestinationPath "$PastaLogs.zip"
        Write-Host "Evidencias complementares em $PastaLogs.zip"
    }
}
