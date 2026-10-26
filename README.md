# TeyTey AutoReady

Extensão Manifest V3 para Chrome que confirma automaticamente o botão **Ready** e tenta entrar no servidor da partida em lobbies 5x5 da Gamers Club. Versão 1.2.0.

## Recursos

- Auto Ready pelo seletor confirmado `button[data-test="btn:ready"]`.
- Auto Join pelo botão `button.EntryServerButton-sc-1ylcea4-4` com o texto exato “Entrar no servidor”.
- Aguarda o botão ficar visível e habilitado.
- Evita cliques repetidos na mesma etapa.
- Histórico local de ações e configurações persistentes.
- Não bloqueia nem acelera anúncios e não coleta credenciais ou cookies.

## Instalação

1. Abra `chrome://extensions` no Chrome.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação**.
4. Selecione a pasta deste repositório.
5. Abra a Gamers Club e use o botão **Ativar**; depois ligue Auto Ready e/ou Auto Join.

O botão **Desativar** pausa a extensão e desmarca as duas funções. Ligar qualquer uma das funções reativa o monitoramento; desligar a última função ativa pausa o monitoramento.

Depois de atualizar os arquivos, clique em **Atualizar** na página de extensões e recarregue a aba da Gamers Club.

## Testes

Com Node.js instalado, execute:

```text
node --test tests/content.test.js
```

O navegador pode exigir uma ação manual para abrir o CS2 por protocolo externo. Antes de usar em partidas reais, verifique as regras vigentes da Gamers Club e a autorização necessária para automações.

Detalhes de instalação, validação e limitações estão em [LEIA-ME.md](LEIA-ME.md).
