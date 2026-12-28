# Atendimento: robô + pessoa

O cliente fala primeiro com o robô. Quando ele pede um atendente, escolhe um assunto que exige uma pessoa ou não é entendido duas vezes, a conversa passa para a equipe no Chatwoot.

```text
Cliente (chat de teste; depois WhatsApp)
        |
        v
Chatwoot (localhost:3002) --webhook assinado--> robo (localhost:3003)
        ^                                          |
        +------------ resposta / transferência ----+
```

O atendimento roda separado do AdminLab, em `compose.atendimento.yaml`, e usa cerca de 1 GB de memória.

## Subir

1. Copie o bloco "Atendimento" de `.env.example` para o seu `.env` e troque os valores.
2. Execute:

```powershell
docker compose -f compose.atendimento.yaml up -d --build
docker compose -f compose.atendimento.yaml ps -a
```

`chatwoot-preparo` deve aparecer como `Exited (0)`: ele cria a conta, o usuário, o chat de teste e o robô, e termina. A primeira subida baixa as imagens e pode demorar.

## Testar

1. Como cliente: abra http://localhost:3003 e use o balão de chat.
2. Como atendente: abra http://localhost:3002 e entre com `CHATWOOT_ADMIN_EMAIL` e `CHATWOOT_ADMIN_PASSWORD` do `.env`.
3. Escreva "oi" e depois "5". A conversa aparece em **Abertas**, e o robô para de responder.
4. Ao marcar a conversa como resolvida, a próxima mensagem do cliente volta para o robô.

Conversas ainda com o robô ficam no filtro **Pendentes**.

## Alterar o menu

Edite `robo/menu.json` e reinicie:

```powershell
docker compose -f compose.atendimento.yaml restart robo
```

- `resposta`: o robô responde. `"transferir": true`: passa para uma pessoa; com `resposta`, envia esse texto ao transferir.
- `palavras`: palavras inteiras que também acionam a opção; acentos e maiúsculas são ignorados.
- `palavrasParaAtendente`: transferem na hora, antes de qualquer opção.
- `horario`: define a mensagem enviada na transferência (0 = domingo, 6 = sábado). Feriados não são considerados.

- `"pedirCodigo": true`: pede o código do imóvel e consulta o AdminLab.
- `imovel` e `imovelNaoEncontrado`: textos da consulta. Campos disponíveis: `{codigo}`, `{nome}`, `{preco}` e `{bairro}`.

## Imóveis

O robô consulta o módulo **Imóveis** do AdminLab (http://localhost:8080), que precisa estar rodando:

```powershell
docker compose up -d --build
```

- O código segue o formato `AP-101`: de 2 a 5 letras, hífen e de 1 a 6 números.
- Só imóveis com status **Ativo** são informados. Marque como Inativo ao vender ou alugar.
- O robô não recebe o endereço completo; a equipe o informa ao confirmar a visita.
- Se o cliente enviar bairro ou link em vez do código, ou se o AdminLab estiver fora do ar, a conversa passa para a equipe.
- `ADMINLAB_ROBO_TOKEN` autoriza a consulta e precisa ser o mesmo nos dois arquivos Compose. Ambos o leem do `.env`.

## Se o robô falhar

O Chatwoot passa a conversa para a equipe automaticamente. Para ver os erros:

```powershell
docker compose -f compose.atendimento.yaml logs robo chatwoot-tarefas
```

## Testes

Requer Node.js 22.18 ou mais novo:

```powershell
cd robo
npm test
```

## Ligar ao WhatsApp

Exige um servidor com HTTPS público, pois a Meta não acessa `localhost`.

1. Publique o Chatwoot atrás de um proxy HTTPS e ajuste `FRONTEND_URL` em `compose.atendimento.yaml`. A porta 3003 é só para teste e não precisa ser publicada.
2. No Chatwoot, crie uma caixa de entrada WhatsApp (WhatsApp Cloud) com os dados do app da Meta.
3. Nas configurações dessa caixa, em configuração do bot, selecione "Robô AdminLab".

O AdminLab precisa ser acessível ao robô nesse servidor; ajuste `ADMINLAB_URL` se necessário. Cada mensagem que ele envia pelo WhatsApp conta como mensagem da empresa na cobrança da Meta.
