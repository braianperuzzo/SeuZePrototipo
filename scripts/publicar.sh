#!/usr/bin/env bash
# Publica o Seu Zé no PythonAnywhere sem alterar o repositório local.
#
# - Exporta origin/main ou o commit público V6 fixado, ancestral com a mesma árvore public/.
# - Não faz checkout, merge, reset nem pull: o repositório termina como estava.
# - Recusa se houver alteração local em arquivo rastreado, se não estiver na main
#   ou se a main local tiver commits que não estão na origin/main.
# - Só apaga pastas que ele mesmo criou, conferidas pelo caminho e pela marca.
#
# Uso: bash scripts/publicar.sh            (destino padrão: ~/seuze-publicado)
#      SEUZE_DESTINO=/caminho/absoluto bash scripts/publicar.sh
set -euo pipefail

MARCA=".publicado-pelo-script"
CONTEUDO_MARCA="seuze-publicado"

falhar() {
  echo "$1" >&2
  echo "Nada foi publicado." >&2
  exit 1
}

REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
HOME_REAL="$(cd "$HOME" && pwd -P)"
DESTINO_INFORMADO="${SEUZE_DESTINO:-$HOME/seuze-publicado}"

# ---------- 1. Validação do destino, antes de qualquer outra coisa ----------

case "$DESTINO_INFORMADO" in
  /*) ;;
  *) falhar "Destino inválido: use um caminho absoluto ($DESTINO_INFORMADO)." ;;
esac
case "$DESTINO_INFORMADO" in
  */./*|*/../*|*/.|*/..|*//*) falhar "Destino inválido: o caminho não pode ter '.', '..' ou barras repetidas ($DESTINO_INFORMADO)." ;;
esac
DESTINO_SEM_BARRA="${DESTINO_INFORMADO%/}"
NOME="$(basename "$DESTINO_SEM_BARRA")"
case "$NOME" in
  ""|"/"|.*) falhar "Destino inválido: nome de pasta vazio ou oculto ($DESTINO_INFORMADO)." ;;
esac
PAI="$(dirname "$DESTINO_SEM_BARRA")"
[ -d "$PAI" ] || falhar "Destino inválido: a pasta $PAI não existe."
PAI_REAL="$(cd "$PAI" && pwd -P)"
DESTINO="$PAI_REAL/$NOME"
NOVO="$DESTINO.novo"
ANTERIOR="$DESTINO.anterior"

case "$DESTINO" in
  "/"|"$HOME_REAL"|"$REPO"|"$REPO"/*) falhar "Destino inválido: $DESTINO não pode ser a raiz, a pasta pessoal nem ficar dentro do repositório." ;;
esac
case "$REPO/" in
  "$DESTINO"/*) falhar "Destino inválido: $DESTINO contém o repositório." ;;
esac
case "$HOME_REAL/" in
  "$DESTINO"/*) falhar "Destino inválido: $DESTINO contém a pasta pessoal." ;;
esac

# Uma pasta só pode ser apagada ou substituída se for diretório comum (sem link) com a marca deste script.
criada_pelo_script() {
  [ -d "$1" ] && [ ! -L "$1" ] && [ -f "$1/$MARCA" ] && [ ! -L "$1/$MARCA" ] && [ "$(cat "$1/$MARCA")" = "$CONTEUDO_MARCA" ]
}
for PASTA in "$DESTINO" "$NOVO" "$ANTERIOR"; do
  if [ -e "$PASTA" ] || [ -L "$PASTA" ]; then
    criada_pelo_script "$PASTA" || falhar "A pasta $PASTA existe e não foi criada por este script. Nada foi substituído nem apagado."
  fi
done

# ---------- 2. Estado do repositório (somente leitura) ----------

cd "$REPO"
[ "$(git rev-parse --abbrev-ref HEAD)" = "main" ] || falhar "O repositório não está na main."
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Há alterações locais em arquivos do repositório:" >&2
  git status --short --untracked-files=no >&2
  falhar "Confira essas alterações antes de publicar; o script não mexe nelas."
fi

# Atualiza só a referência remota; a cópia de trabalho e a main local não mudam.
git fetch --quiet origin refs/heads/main:refs/remotes/origin/main
ALVO="$(git rev-parse --verify "origin/main^{commit}")"
if [ -n "$(git rev-list "origin/main..main")" ]; then
  falhar "A main local tem commits que não estão na origin/main (não aprovados no GitHub)."
fi
VERSAO="$(git log -1 --format=%h "$ALVO")"
if [ "$(git rev-parse main)" != "$ALVO" ]; then
  echo "A main local está atrás da origin/main; publicando a origin/main ($VERSAO) sem alterar a cópia local."
fi

# No fechamento V6, o manifesto referencia o commit dos bytes públicos.
# Commits posteriores só podem acompanhá-lo quando preservarem essa árvore.
if [ -n "${SEUZE_COMMIT_PUBLICO:-}" ]; then
  [[ "$SEUZE_COMMIT_PUBLICO" =~ ^[0-9a-f]{40}$ ]] || falhar "Informe o SHA completo da referência pública."
  git merge-base --is-ancestor "$SEUZE_COMMIT_PUBLICO" "$ALVO" || falhar "Referência fora da história de origin/main."
  [ "$(git rev-parse "$SEUZE_COMMIT_PUBLICO:public")" = "$(git rev-parse "$ALVO:public")" ] || falhar "A pasta public de origin/main diverge da referência."
  ALVO="$SEUZE_COMMIT_PUBLICO"
  VERSAO="$(git -c core.abbrev=7 log -1 --format=%h "$ALVO")"
fi

# ---------- 3. Cópia limpa da origin/main em pasta nova ----------

if [ -e "$NOVO" ]; then rm -rf -- "$NOVO"; fi
mkdir -- "$NOVO"
printf '%s\n' "$CONTEUDO_MARCA" > "$NOVO/$MARCA"
if [ -n "${SEUZE_COMMIT_PUBLICO:-}" ]; then
  git -c core.autocrlf=false -c core.abbrev=7 archive --format=tar "$ALVO" public
else
  git archive --format=tar "$ALVO" public
fi | tar -x -C "$NOVO" --strip-components=1
grep -q "$VERSAO" "$NOVO/js/versao.js" || falhar "A versão gravada em js/versao.js não confere com $VERSAO. A pasta $NOVO ficou para conferência."
[ -f "$NOVO/index.html" ] || falhar "A cópia não tem index.html. A pasta $NOVO ficou para conferência."

# Inventário verificável dos arquivos servidos, incluindo o identificador do build.
(
  cd "$NOVO"
  find . -type f ! -path "./$MARCA" ! -path "./SHA256SUMS" -print0 \
    | LC_ALL=C sort -z \
    | xargs -0 sha256sum > SHA256SUMS
  sha256sum --check --quiet SHA256SUMS
)

# ---------- 4. Troca das pastas ----------

if [ -d "$DESTINO" ]; then
  if [ -e "$ANTERIOR" ]; then rm -rf -- "$ANTERIOR"; fi
  mv -- "$DESTINO" "$ANTERIOR"
fi
mv -- "$NOVO" "$DESTINO"

echo "Publicado: $VERSAO (fonte $ALVO) em $DESTINO."
if [ -d "$ANTERIOR" ]; then echo "Versão anterior guardada em $ANTERIOR."; fi
echo "Confira https://zetech.pythonanywhere.com/ e, se a aba Web pedir, clique em Reload."
