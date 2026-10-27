# TeyTey AutoReady

Extensão Manifest V3 para Chrome que confirma automaticamente o botão **Ready** e tenta entrar no servidor da partida em lobbies 5x5 da Gamers Club. Versão 1.2.0.

## Recursos

- Auto Ready pelo seletor confirmado `button[data-test="btn:ready"]`.
- Auto Join pelo botão `button.EntryServerButton-sc-1ylcea4-4` com o texto exato “Entrar no servidor”.
- Aguarda o botão ficar visível e habilitado.
- Evita cliques repetidos na mesma etapa.
- Acompanha lobby, Ready, veto de mapas, anúncio e liberação da entrada.
- Monitora e automatiza somente a aba ativa da Gamers Club.
- Histórico por ciclo, estado persistente e finalização manual da partida.
- Depois do Auto Join, pede confirmação manual de entrada; o clique sozinho não é tratado como conexão ao CS2.
- Não bloqueia nem acelera anúncios e não coleta credenciais ou cookies.

## Instalação

1. Abra `chrome://extensions` no Chrome.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação**.
4. Selecione a pasta deste repositório.
5. Abra o popup e use **Ativar** para permitir cliques automáticos; depois ligue Auto Ready e/ou Auto Join. O acompanhamento de status da aba ativa funciona mesmo com os cliques automáticos desligados.

O botão **Desativar** pausa os cliques automáticos e desmarca as duas funções. O status continua acompanhando a aba ativa sem precisar atualizar a página.

Depois de atualizar os arquivos, clique em **Atualizar** na página de extensões e recarregue a aba da Gamers Club.

## Testes

Com Node.js instalado, execute:

```text
node --test tests/*.test.js
```

O navegador pode exigir uma ação manual para abrir o CS2 por protocolo externo. Antes de usar em partidas reais, verifique as regras vigentes da Gamers Club e a autorização necessária para automações.

As fontes Space Grotesk e DM Sans estão incluídas localmente. Detalhes de instalação, validação e limitações estão em [LEIA-ME.md](LEIA-ME.md).
