<p align="center"><img src="public/icon.png" width="96" alt=""></p>
<h1 align="center">БЖУшка</h1>
<p align="center">Дневник питания, в который ничего не нужно вводить.<br>Сфотографировали еду – получили калории и БЖУ.</p>

<table>
<tr>
<td><img src="docs/main.png" alt="Главный экран: остаток калорий, БЖУ и вода за день"></td>
<td><img src="docs/photo.png" alt="Оценка блюда по фото: калории, белки, жиры и углеводы"></td>
<td><img src="docs/water.png" alt="Окно «Выпили воды?», которое открывается из уведомления"></td>
<td><img src="docs/settings.png" alt="Настройки: данные о себе и норма на день"></td>
</tr>
<tr>
<td align="center">Весь день на одном экране</td>
<td align="center">Оценка по фото</td>
<td align="center">Вода в одно касание</td>
<td align="center">Норма под вас</td>
</tr>
</table>

## Что умеет

- **Фото вместо ввода.** Claude определяет блюдо и примерно оценивает порцию, калории и БЖУ. Результат можно поправить.
- **Личная норма.** Рассчитывается по росту, весу, возрасту, активности и цели: похудеть, держать вес или набрать.
- **Вода.** Кнопки «+» и «−» по 250 мл, норма считается по весу.
- **Напоминания.** Уведомление на iPhone, если давно не пили.
- **История.** Календарь по дням, удаление записи свайпом.

## Как устроено

```mermaid
flowchart LR
  A[iPhone] <-->|Wi-Fi или Tailscale| B[БЖУшка на вашем ПК]
  B -->|фото еды| C[Claude]
  C -->|калории и БЖУ| B
```

Каждый запускает БЖУшку у себя: дневник хранится на вашем компьютере. Фото для оценки и данные для расчёта нормы отправляются в Anthropic через ваш аккаунт. Сторонних библиотек в проекте нет.

## Запуск

Нужны Windows, iPhone и свой доступ к Claude Code: платная подписка Claude или аккаунт Claude Console. На бесплатном плане Claude Code не работает.

1. Откройте PowerShell и установите [Node.js](https://nodejs.org) и [Claude Code](https://claude.com/claude-code):

   ```powershell
   winget install OpenJS.NodeJS.LTS
   winget install Anthropic.ClaudeCode
   ```

2. Откройте новое окно PowerShell и войдите в свой аккаунт: `claude auth login`
3. Скачайте проект: **Code → Download ZIP**. Распакуйте архив и откройте `Start.cmd`.
4. Если Windows спросит про доступ Node.js к сети, разрешите **частные сети**.
5. Подключите iPhone к тому же Wi-Fi, наведите камеру на QR-код и добавьте БЖУшку на экран «Домой».

Для доступа вне дома и уведомлений нужен бесплатный [Tailscale](https://tailscale.com/download). Все шаги описаны в [инструкции](Инструкция.md).

## Важно

- Оценка по фото и расчёт нормы примерные и не заменяют совет врача.
- Это независимый проект, не связанный с Anthropic. Используйте Claude по [правилам Anthropic](https://code.claude.com/docs/en/legal-and-compliance).
- Лицензия [MIT](LICENSE), кроме материалов ниже.

## Чужие материалы

- Фото блюда на скриншоте: [Chicken And Broccoli @ Bamboo Asian Cuisine](https://commons.wikimedia.org/wiki/File:Chicken_And_Broccoli_@_Bamboo_Asian_Cuisine.jpg), автор Discover Lehigh Valley, PA, лицензия [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Фото уменьшено и вставлено в экран приложения.
- Иконка шестерёнки: [Lucide](https://lucide.dev), [лицензия ISC](LICENSE-lucide.txt).
