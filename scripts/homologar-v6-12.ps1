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
$encodingAnterior = [Console]::OutputEncoding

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
        $checkpoint = (Ler-Entrada 'checkpoint.json') | ConvertFrom-Json
        $esperada = (Get-Content -LiteralPath $referencia -Raw -Encoding utf8 | ConvertFrom-Json).candidateId
        $problemas = @()
        if ($checkpoint.runInfo.id -ne $zip.BaseName -or $checkpoint.results.Count -ne $consolidado.results.Count) {
            $problemas += 'Checkpoint difere do consolidado.'
        }
        $catalogo = (Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $kit 'expectativas-eventos.json') | ConvertFrom-Json).PSObject.Properties.Name
        foreach ($motor in 'chromium','firefox','webkit') {
            $casos = @($consolidado.results | Where-Object { ($_.browser -split ' ')[0] -eq $motor })
            $roteiros = @($casos | ForEach-Object { $_.id -replace "^$motor-[0-9]+-(light|dark|auto)-", '' })
            if ($casos.Count -ne 40 -or (Compare-Object -ReferenceObject $catalogo -DifferenceObject $roteiros)) {
                $problemas += "Catalogo incompleto ou repetido em $motor."
            }
        }
        for ($i = 0; $i -lt $consolidado.results.Count; $i++) {
            $caso = $consolidado.results[$i]
            $metadados = @($caso.artifacts | Where-Object { $_.kind -eq 'metadata' -and $_.path -like '*/resultado.json' })
            $registros = @($checkpoint.results[$i])
            if ($metadados.Count -eq 1) {
                $registros += (Ler-Entrada $metadados[0].path) | ConvertFrom-Json
            } elseif ($caso.status -ne 'blocked') {
                $problemas += "$($caso.browser)/$($caso.id) sem resultado individual unico."
            }
            foreach ($registro in $registros) {
                if ($registro.id -ne $caso.id -or $registro.browser -ne $caso.browser -or $registro.status -ne $caso.status -or
                    $registro.buildVerification.status -ne $caso.buildVerification.status -or
                    $registro.buildVerification.verifiedCandidateId -ne $caso.buildVerification.verifiedCandidateId) {
                    $problemas += "Divergencia em $($caso.browser)/$($caso.id)."
                }
            }
        }
        $resumo = [ordered]@{
            rodada = $zip.BaseName
            entradasZip = $archive.Entries.Count
            inventarioZip = 'conferido'
            candidatoEsperado = $esperada
            candidatoVerificado = $identidade.verifiedCandidateId
            corresponde = ($identidade.status -eq 'matched' -and $identidade.verifiedCandidateId -eq $esperada)
            resultados = $consolidado.summary
            inconsistencias = $problemas
        }
        $resumo | ConvertTo-Json -Depth 5 | Set-Content "$PastaLogs/resumo-zip.json" -Encoding utf8
        if (-not $resumo.corresponde) { throw 'Identidade local da rodada insuficiente. Consulte publicacao.json no ZIP.' }
        if ($problemas.Count) { throw 'Confira as inconsistencias em resumo-zip.json.' }
    } finally { $archive.Dispose() }
}

$transcriptAtivo = $false
$inventarioInicialCompleto = $false
$falhaPrincipal = $null
$evidenciaInsuficiente = @()
$alterados = @()
try {
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    Start-Transcript -Path "$PastaLogs/execucao-local.txt" | Out-Null
    $transcriptAtivo = $true
    Copy-Item -LiteralPath $referencia, '.\docs\consolidacao-v6-12.md' -Destination $PastaLogs
    $manual = Join-Path $PastaLogs 'manual'
    New-Item -ItemType Directory -Path $manual | Out-Null
    $itens = 'Acesso em sessao limpa','Canais e perfis','Teclado e temas','Formulario e retomada','Contratacao','Negociacao e reserva','Fechamento e avaliacao','Agenda M08 e remarcacao','Cancelamento e contestacao','Cadastro e recuperacao','Plano Pro','Operacao e indicadores','Reinicio','Tecnologia assistiva e aparelho fisico'
    $itens += 'TM01: Bruno e Elias, revisao apos recarga, saldo, liquidacao e avaliacao','TM01: recusa, mediacao e aceite das partes'
    $itens += 'Revisao do valor: Bruno e Joana, R$ 450, saldo R$ 420, comissao R$ 45 e repasse R$ 405','D12c: Luciana, torneira em Rio dos Cedros sem oferta e continuidade'
    $itens | ForEach-Object {
        [pscustomobject]@{ Item=$_; Data=''; URL=''; Aparelho=''; Sistema=''; Navegador=''; Tema=''; Dimensoes=''; TecnologiaAssistiva=''; Observacao=''; Resultado='pendente'; Evidencia='' }
    } | Export-Csv "$manual/inspecao.csv" -NoTypeInformation -Encoding utf8
    Registrar-Fontes 'antes'
    $inventarioInicialCompleto = $true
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
} catch {
    $falhaPrincipal = $_
    throw
} finally {
    if ($falhaPrincipal) {
        $evidenciaInsuficiente += "Falha da coleta: $($falhaPrincipal.Exception.Message)"
        $evidenciaInsuficiente += $falhaPrincipal.ScriptStackTrace
    }
    foreach ($etapa in 'node-versao','playwright-raiz','playwright-kit') {
        if ($codigos.Contains($etapa) -and $codigos[$etapa] -ne 0) {
            $evidenciaInsuficiente += "Falha na preparacao: $etapa retornou $($codigos[$etapa]). Consulte $etapa.log."
        }
    }
    try {
        $formatos = 'fontes-{0}-sha256.txt','git-refs-{0}.txt','git-indice-{0}.patch','git-diff-{0}.patch','git-status-{0}.txt'
        $faltam = @($formatos | ForEach-Object { $_ -f 'antes' } |
            Where-Object { -not (Test-Path -LiteralPath (Join-Path $PastaLogs $_) -PathType Leaf) })
        if (-not $inventarioInicialCompleto -or $faltam.Count) {
            $evidenciaInsuficiente += "Inventario inicial ausente ou incompleto. Arquivos ausentes: $($faltam -join ', ')."
        } else {
            Registrar-Fontes 'depois'
            $alterados = foreach ($formato in $formatos) {
                $antes = Join-Path $PastaLogs ($formato -f 'antes')
                $depois = Join-Path $PastaLogs ($formato -f 'depois')
                if ((Get-FileHash -LiteralPath $antes).Hash -ne (Get-FileHash -LiteralPath $depois).Hash) {
                    $formato
                    Compare-Object -ReferenceObject ([string[]]@(Get-Content -LiteralPath $antes)) -DifferenceObject ([string[]]@(Get-Content -LiteralPath $depois)) | Out-String -Width 4096
                }
            }
            if ($alterados) { $alterados | Set-Content "$PastaLogs/alteracoes.txt" -Encoding utf8; Write-Warning 'O checkpoint mudou. Analise alteracoes.txt.' -WarningAction Continue }
            elseif (-not $falhaPrincipal) { 'Fontes, HEAD, indice e estado Git estaveis.' | Set-Content "$PastaLogs/estabilidade.txt" }
        }
    } catch {
        $evidenciaInsuficiente += "Falha ao conferir os inventarios: $($_.Exception.Message)"
    }
    try {
        if ($transcriptAtivo) { Stop-Transcript | Out-Null }
    } catch {
        $evidenciaInsuficiente += "Falha ao encerrar o transcript: $($_.Exception.Message)"
    }
    try {
        [Console]::OutputEncoding = $encodingAnterior
    } catch {
        $evidenciaInsuficiente += "Falha ao restaurar a codificacao do console: $($_.Exception.Message)"
    }
    if ($evidenciaInsuficiente.Count) {
        try {
            $evidenciaInsuficiente | Set-Content "$PastaLogs/evidencia-insuficiente.txt" -Encoding utf8
            Write-Warning "Evidencia insuficiente. Consulte $PastaLogs/evidencia-insuficiente.txt." -WarningAction Continue
        } catch {
            Write-Warning "Falha ao gravar evidencia-insuficiente.txt: $($_.Exception.Message)" -WarningAction Continue
            Write-Warning ($evidenciaInsuficiente -join [Environment]::NewLine) -WarningAction Continue
        }
    }
    try {
        Compress-Archive -Path "$PastaLogs/*" -DestinationPath "$PastaLogs.zip"
        Write-Host "Evidencias complementares em $PastaLogs.zip"
    } catch {
        $evidenciaInsuficiente += "Falha ao criar o ZIP complementar: $($_.Exception.Message)"
        Write-Warning "$($evidenciaInsuficiente[-1]) Logs disponiveis em $PastaLogs." -WarningAction Continue
        try {
            $evidenciaInsuficiente | Set-Content "$PastaLogs/evidencia-insuficiente.txt" -Encoding utf8
        } catch {
            Write-Warning "Falha ao gravar evidencia-insuficiente.txt: $($_.Exception.Message)" -WarningAction Continue
        }
    }
}
if ($evidenciaInsuficiente.Count -or $alterados -or @($codigos.Values | Where-Object { $_ -ne 0 }).Count) {
    throw 'Coleta encerrada com pendencias. Confira codigos.json, logs e os registros de encerramento antes do aceite.'
}
