// Snag's user guide, sent to the support desk once per version so its assistant can answer from it.
// Keep it in step with the app: any change to a screen or button updates this text.
window.SNAG_GUIDE = `# Snag user guide

Snag (also called Import Recipe App) keeps recipes from websites. It "snags" the recipe from a page,
leaves the ads and the life story behind, and keeps the ingredients and steps in your Sticker Book.

## Getting Snag

- **Laptop (Chrome or Edge):** Snag is a browser extension. It is installed from a folder: open
  chrome://extensions (or edge://extensions), turn on Developer mode at the top right, click
  "Load unpacked" and pick the snag-extension folder (the one with manifest.json in it, not the
  fonts or img folder inside it). To find it later, click the puzzle-piece icon to the right of the
  address bar and pin Snag. To update, copy the new files over the old folder and click the round
  reload arrow on Snag's card in chrome://extensions.
- **iPhone and iPad:** open https://michaelgaylan.github.io/snag-recipes/ in Safari, tap Share, then
  "Add to Home Screen". Then add the "Snag It" shortcut from the Set up Snag page (#setup), which
  has a "Get Snag It" button.
- **Android:** open the same address in Chrome, then tap "Install Snag" on the Set up Snag page (or
  Chrome's ⋮ menu › Add to Home screen › Install).

## Snagging a recipe

- **Laptop:** on a recipe page, right-click anywhere and choose Add to › Import Recipe App ·
  Snag it! The page scrolls to the recipe, a pink dashed box marks it, and the cartoon hand reaches
  down to that spot and grabs it (with a whoosh and a pop, unless Snag sounds are off in Settings ›
  Sounds). The recipe lands in your Sticker Book. If a page has no
  recipe data, select the recipe text first, then right-click the selection and Snag it.
- **iPhone:** in Safari, tap Share › Snag It. The shortcut reads the page, copies the recipe and
  opens Snag; tap Add. If iPhone says "scripting actions are disabled", go to Settings › Apps ›
  Shortcuts › Advanced and turn on Allow Running Scripts.
- **Android:** in Chrome, tap ⋮ › Share › Snag. Snag reads the link with a reader service.
  Some sites refuse the reader (Allrecipes, Serious Eats, Simply Recipes, EatingWell, and sites with
  a robot check). Snag then says "<site> said no": select all the recipe text on the page, then
  Share › Snag to snag the text instead.
- Snag looks for the recipe data that most recipe sites include. Without it, Snag reads the page
  text; check the ingredients and steps look right. The recipe view says which way it was snagged.

## The Sticker Book

- Every snagged recipe is a round sticker. Search finds recipes by name, site or ingredient.
- Sort chips: Newest, A to Z, Most cooked, Shiny.
- Group tabs (Cuisine, Meal, Main ingredient, Diet, Time, Occasion, Method, My tags) sit in three
  equal columns. Tap a group, then a tag tab such as Italian or Dinner: its dishes slide down from
  under the tabs. There is no "All" view; search shows every dish.
- Tap a dish to open the recipe in a full-width popup. Tap the X or outside it to close.
- Shiny stickers (cooked 5 times) have a blue ring, a blue star, a soft shine and twinkling sparkles.
  Cooked 10 times, a sticker turns gold with extra sparkles.
- At the top of the Sticker Book, the pink cart button opens the Grocery list (see Grocery list).

## Collections

- A collection is your own set of recipes, like "Holiday baking" or "Friday nights". One recipe can be
  in several collections. Collections sync through Dropbox with the recipes.
- In the Sticker Book, tap the Collections tab (last of the group tabs, with a dashed border). Type a
  name in "New, like Holiday baking" and tap Add. Tap a collection to slide its dishes down; tap it
  again to put them away. The × next to a collection deletes it (the recipes stay).
- With a collection open, "Grocery list" puts all its recipes on the grocery list, and "Share
  collection" makes a link to send (see Sharing).
- In a recipe, under Collections, tap a collection to put the recipe in it (blue) or take it out, or
  type a new name and tap Add.

## A recipe

- Tap the round food photo to see it full width; tap again to close it.
- Tick ingredients as you go. Change servings with − and +; "Original amount" resets it.
- Cups / Grams switches units. Grams are converted from cups using typical weights.
- "Sort into": file the recipe under tags; Snag guesses Meal and other tags on its own.
  Under My tags, type a name and tap Add to make your own tag.
- "Cook mode" opens the recipe one step at a time (see Cook mode).
- "I cooked it!" counts cooks. After 5 cooks the sticker turns shiny with a blue star and sparkles;
  after 10 it turns gold.
- "Add to grocery list" puts the recipe's ingredients on the grocery list, at the servings shown;
  it then says "On the grocery list" (tap again to take it off).
- "Share recipe" makes a link to send to a friend (see Sharing).
- "Clear ticks" clears the ticks. "Delete sticker" removes the recipe (it asks first).
- "from <site>" opens the original page.

## Cook mode

- In a recipe, tap "Cook mode". The screen turns dark with one step at a time in big text, and
  "Step 3 of 9" at the top with a bar of dashes showing how far along you are.
- Tap "Next ›" or "‹ Back" (or swipe left and right on a phone; on a computer the arrow keys and the
  space bar work too). The last step's button says "Finish ✓", which shows "All done!" with an
  "I cooked it!" button.
- Times in a step (like "bake 25–30 minutes") are yellow buttons. Tap one to start a timer for it
  (a range uses the shorter time). Running timers count down above the big buttons; ❚❚ pauses,
  ▶ resumes, ✕ stops. When a timer is up it rings and shakes until you tap OK (timers ring even with
  Snag sounds off). Several timers can run at once.
- "Ingredients" slides up the ingredient list (at the servings and units you picked); ✕ closes it.
- "Hands-free": Snag reads each step out loud and listens for "next", "back", "repeat", "start
  timer" and "ingredients". The first time, allow the microphone. While it is on, your browser's own
  speech service hears you (Google's in Chrome, Apple's on iPhone); Snag keeps nothing. Tap it again
  to stop listening. Snag never listens while it is reading out loud. Some browsers can't listen;
  Snag then says so, turns Hands-free off, and the buttons still work.
- On iPhone and iPad, Apple doesn't let home-screen apps listen, so in the home-screen Snag the
  Hands-free button only says so (use Next or swipe). In Safari it may work if Siri is turned on.
- The screen stays on while cook mode is open, where the device allows it (it says so at the bottom).
- ✕ at the top left leaves cook mode. If a timer is still running, Snag asks first.

## Grocery list

- Open it with the pink cart button at the top of the Sticker Book. "+ Pick recipes" shows all your
  recipes with tick boxes (with a search box); tick the ones you plan to cook, then "Done picking".
  Recipes can also be added from a recipe ("Add to grocery list") or a collection ("Grocery list").
- The shopping list joins up the ingredients of all picked recipes: the same ingredient is added up
  (cups and spoons together, grams and kilos together) and grouped by aisle: Fruit & veg, Meat & fish,
  Dairy & eggs, Bread & grains, Pantry, Spices & baking, Other. Under an item it says which recipes
  need it.
- Tick items as you shop. Type in "Add something else" and tap Add for your own items (My extras).
- "Share list" sends the items not yet ticked as text (or copies them). "Clear ticks" unticks all.
  "Start a new list" empties the list (it asks first; recipes stay in the Sticker Book).
- The × next to a recipe at the top takes it off the list. The grocery list is kept on this device
  or computer only; it does not sync.

## Sharing a recipe or collection

- "Share recipe" (in a recipe) or "Share collection" (in an open collection) shows a link with
  "Copy link", "Email it" and, where the device has one, "More ways…" (its share menu).
- The friend opens the link in any web browser; they don't need Snag. They see the recipe (or the
  collection's recipes to tap through), with "Save to my Sticker Book", "Print", and "Get Snag".
  On a computer with the Snag extension, right-click the page › Snag it! also works.
- The recipe is packed into the link itself, after the "#", which is never sent to any server: no
  server keeps it. Only the recipe goes: not your ticks, cook counts or tags.
- Long collections make long links; email works better than text messages for those. If a link was
  cut off, Snag says "This link is broken": ask for it again.

## Keeping recipes safe

- Dropbox sync: tap Connect Dropbox in the Sticker Book and sign in once. Each recipe is saved as one
  file in Apps/<Snag's app folder> in Dropbox, and every device signed in to the same Dropbox gets
  the same recipes. Snag syncs when it opens, after edits and after each snag.
- Back up recipes saves a .json file; Restore backup adds the recipes from one (it never deletes).

## Updates

- The phone app updates itself: close it fully and open it again to pick up a new version.
- The laptop extension updates when you copy the new folder over the old one and reload it.
- The version and build are at the bottom of the Sticker Book and in Settings › About Snag.

## Settings

- Tap the Settings gear at the top right of the Sticker Book (there is also a Settings button at the
  bottom). At the top of Settings is a small coffee cup with "Buy me a coffee" (see Buy me a coffee
  below). Settings has six sections: Themes, Sounds, Share app, Help, Report a problem, and About Snag.
- All sections start closed. Tap a section's name to open it; opening another section closes the one
  that was open. Tap an open section's name again to close it.
- **Themes:** at the top is the theme in use. Below it are tabs: Snag Classic (yellow, pink and ink
  blue, the original look), Coffee & bakery, Fruit, Italian, Grill & BBQ and Sweets. The tabs start
  closed. Tap one and its food pictures slide down like cards; tap a picture to use it as Snag's
  full-screen background on the phone and the laptop (the tab then closes). Tap the open tab again to close it; tapping another tab
  closes the open one and opens the new one.
- **See-through slider** (shown with a picture theme): slide right to make the picture more
  see-through, down to just a soft tint of its colour; slide left for the full picture.
- The theme and the slider are kept on this device or computer only.
- **Sounds:** the Snag sounds switch (pink = on). On: a whoosh and a pop when the hand snags a
  recipe, and a sparkle when a sticker goes shiny or gold. "Play the snag sound" plays it. Kept on
  this device or computer only. Cook-mode timers ring either way.
- **Share app:** shows Snag's link (michaelgaylan.github.io/snag-recipes/#setup). "Share app" opens the
  phone's or computer's share menu (or copies the link where there is none); "Copy link" copies it.
  The link opens a page with the setup steps for a friend's iPhone or Android phone.
- **Help:** this guide, one topic per fold.
- **Report a problem:** buttons for Report a problem and My tickets.
- **About Snag:** the version, build, whether it is the phone app or the laptop extension, what's new,
  and a "Buy me a coffee" button.

## Buy me a coffee

- Snag is free. "Buy me a coffee" is an optional tip for the developer; it unlocks nothing and Snag
  works the same without it. Tapping any "Buy me a coffee" button opens the developer's Square
  payment page in a new tab, where the payment is made (Snag never sees card details).
- It is always at the top of Settings (the coffee cup) and in Settings › About Snag.
- Now and then Snag gently reminds you, taking turns: a soft card that slowly drifts along the bottom
  of the Sticker Book, or a small wiggling coffee cup that pops up in the corner after a snag or after
  tapping "I cooked it!". Neither blocks anything. Tap × to close it, or "Don't ask again" to stop
  the reminders for good (the buttons in Settings stay).
- Reminders never show in the first 3 days or the first 5 times Snag is opened. After that there is at
  most one reminder every 2 weeks. After tapping "Buy me a coffee", there are no reminders for 90 days.
- These counts are kept on this device or computer only. Nothing is tracked or sent anywhere.

## Report a problem

- At the bottom of the Sticker Book (or in Settings › Report a problem), tap Report a problem. In a recipe, tap "Problem with this
  recipe?" to send that recipe's web address too. Type what happened, optionally add a screenshot,
  your name and your email (replies are emailed to you too), and tap Send.
- You get a ticket number like SUP-0012. My tickets shows your tickets, their replies, and lets you
  reply, close a ticket when it is fixed, or reopen it.
- When Snag support replies, Snag shows it the next time you open it: a "Snag support replied"
  banner at the top of the Sticker Book with a "See the reply" button, a pink number on the My tickets
  button, and "New reply" on that ticket in My tickets. On the laptop the number also shows on Snag's
  icon to the right of the address bar.
- Reply alerts when Snag is closed: in My tickets (or after sending a report) tap "Turn on reply
  alerts", then Allow. Tapping the alert opens the reply. On iPhone and iPad this only works once Snag
  is added to the Home Screen (iOS 16.4 or later). "Turn off" stops them. If alerts were blocked,
  allow notifications for Snag in the phone's Settings (or Chrome's site settings) and try again.
- My tickets belong to this device and browser. Clearing the browser's data starts a fresh list;
  replies still arrive by email if you gave one.

## Common problems

- "Nothing to snag": the page has no recipe Snag can find. Select the ingredients and steps first,
  then right-click the selection (laptop) or Share it to Snag (phone).
- Steps or ingredients missing or mixed up: the site's recipe data was incomplete. Report it with
  "Problem with this recipe?" so the sifter can be improved.
- Photo missing: some sites block their photos from other apps; Snag shows a food icon instead.
- "Dropbox sign-in expired. Connect again.": tap Connect Dropbox again.
- Snag costs nothing and has no purchases or accounts. "Buy me a coffee" is an optional tip paid on
  Square's page, not in Snag. Questions about a tip, money or anything else Snag doesn't do go to a person.
`;
