import {
  ChartNoAxesCombined, CircleDashed, Images, LifeBuoy, MessagesSquare, Rocket,
  Settings2, ShoppingBag, UsersRound, type LucideIcon,
} from 'lucide-react'

export type Section = {
  heading: string
  text?: string
  steps?: string[]
  note?: string
  demo?: 'comment' | 'chat'
}

export type Guide = {
  slug: string
  title: string
  intro: string
  sections: Section[]
}

export type Topic = {
  slug: string
  title: string
  description: string
  icon: LucideIcon
  guides: Guide[]
}

export const topics: Topic[] = [
  {
    slug: 'getting-started', title: 'Getting started', icon: Rocket,
    description: 'Connect Instagram and publish your first automation.',
    guides: [
      {
        slug: 'overview', title: 'What is Narrial AI?',
        intro: 'Narrial AI helps businesses answer Instagram comments and direct messages. You can write a fixed reply or teach the catalog assistant how to answer product questions.',
        sections: [
          { heading: 'Choose a starting point', text: 'If someone comments “link” on a Reel, use **Post & Reel Comments** to send the product page privately. If they message you directly, use **Incoming Messages** to offer a choice of replies. Use **Story Replies** to send a DM when someone replies to a story.' },
          { heading: 'Answer product questions', text: 'For questions that depend on the item, connect your store on **Home**. Review the products and policies, match items to posts, then preview the assistant’s answers before enabling it.', note: 'The catalog assistant and published automations have separate controls. Pausing the assistant leaves your published rules in place.' },
          { heading: 'Find your way around', text: 'Use **Home** for setup and recent activity, **Automations** to edit rules, **Contacts** to find a customer and **Stats** to compare results. Open **Settings** to manage Instagram access. On mobile, tap **Menu** for the full sidebar.' },
        ],
      },
      {
        slug: 'connect-instagram', title: 'Connect Instagram',
        intro: 'The workspace owner can connect a professional Instagram account. Check which account you’re signed into before you authorize access.',
        sections: [
          { heading: 'Sign in to Narrial', text: 'Choose **Log in** on the Narrial homepage, then **Continue with Instagram**. Complete sign-in. If the Instagram authorization screen opens automatically, you can go straight to approving access.' },
          { heading: 'Approve Instagram access', steps: [
            'On **Home**, select **Connect Instagram**. You can also open **Settings → Connected accounts**.',
            'Choose the professional account you want Narrial to manage in the Meta authorization window.',
            'Review the requested access to your profile, media, comments, messages and content publishing. Approve the connection to return to Narrial.',
          ] },
          { heading: 'Verify the connection', text: 'Open **Settings → Connected accounts** and check that the connected handle is correct. If you can’t see a connect button, check your role under **Settings → Team members**.', note: 'Connecting a profile gives Narrial access. You still choose which automations to publish.' },
        ],
      },
      {
        slug: 'first-automation', title: 'Your first automation',
        intro: 'Send a link when someone asks for it on one Instagram Reel. This example uses a fixed message, so you can start without importing a catalog.',
        sections: [
          { heading: 'Pick the Reel', steps: [
            'As the workspace owner, open **Home → New automation → Post & Reel Comments**.',
            'Select the name at the top and enter a name you’ll recognize, such as “Sandal Reel link”.',
            'Choose **A specific post or Reel** and select the Reel that features the product.',
          ] },
          { heading: 'Set up the reply', steps: [
            'In **Comment trigger**, keep **link** and remove **price** if you only want link requests. Choose **Exact word**.',
            'Under **Public reply to comments**, check the wording or turn off **Reply publicly**.',
            'Under **Direct message**, write a short reply. Select **Add website link**, enter a label such as “View sandals” and paste your product URL.',
          ] },
          { heading: 'Test and publish', text: 'In **Preview**, enter “Link please!” in the comments view. Check the DM view for the right destination. Try “What sizes?” as a negative test. When you’re ready, select **Publish** and look for **Live** in Automations.', note: 'Preview is a simulation. Only new eligible comments after publication can trigger the rule.' },
        ],
      },
      {
        slug: 'manage-automations', title: 'Manage automations',
        intro: 'Use Automations to see which rules are running, check recent activity and change what customers receive.',
        sections: [
          { heading: 'Find a published rule', text: 'Search by name or keyword and use the status filters. The table shows seven days of activity. **Live** means the rule is active. **Paused** means it’s switched off. For **Needs attention**, read the delivery message under the status.' },
          { heading: 'Edit or pause', text: 'As the owner, use the pencil to edit a rule. Preview the change and choose **Republish** for a published comment rule or **Publish** in the chat editor. Use the switch in the list to pause or resume.', note: 'Pausing or republishing a comment rule cancels queued work for its previous version.' },
          { heading: 'Remove an automation', text: 'Choose the trash icon and check the rule name and trigger in the confirmation dialog. **Delete** permanently removes the automation and cancels its queued replies. Use **Cancel** if you only want to pause it.' },
        ],
      },
    ],
  },
  {
    slug: 'comments', title: 'Post & Reel comments', icon: Images,
    description: 'Turn comments into public replies and private DMs.',
    guides: [
      {
        slug: 'select-posts', title: 'Choose posts and Reels',
        intro: 'Use one rule for a product campaign or a broader rule for questions that have the same answer across your account.',
        sections: [
          { heading: 'Target one post', text: 'Select **New automation → Post & Reel Comments**. Under **Selection mode**, choose **A specific post or Reel**. Pick the thumbnail and check it in Preview. Use this option when your reply includes a link to a particular item.' },
          { heading: 'Cover the whole account', text: 'Select **All posts and Reels** for new comments on both existing and future content. For example, use “shipping” to share a store-wide delivery policy.' },
          { heading: 'Resolve overlapping rules', text: 'A new top-level comment can trigger one rule. A matching rule for that post takes priority over a matching account-wide rule. If the specific rule’s keyword doesn’t match, the broader rule can still apply.' },
        ],
      },
      {
        slug: 'keywords', title: 'Comment keywords',
        intro: 'A comment can match any one of your keywords. Use the tester to see how a whole word and a partial match differ.',
        sections: [
          { heading: 'Choose a trigger', text: 'In **Comment trigger**, choose **Specific keywords**. Type each term and press **Enter** or **Add**. Remove unused defaults. Narrial accepts up to 50 keywords, each up to 80 characters. **Any comment** skips the keyword check.' },
          { heading: 'Try a comment', text: 'With **Contains keyword**, “link” also matches “blink”. With **Exact word**, “Link please!” matches and “blink” doesn’t. Both modes ignore capitalization.', demo: 'comment' },
          { heading: 'Check your automation', text: 'In the editor, open **Preview** and enter a sample under **Test a customer comment**. Try a phrase your customers use and a similar phrase that should be ignored.' },
        ],
      },
      {
        slug: 'public-replies', title: 'Public replies and variations',
        intro: 'A public reply appears under the customer’s comment. You can use it on its own or pair it with a private message.',
        sections: [
          { heading: 'Write a manual reply', steps: [
            'Open **Public reply to comments** and turn on **Reply publicly**.',
            'Choose **Manual reply**. Write the first response in **Reply variation 1**.',
            'Select **Add reply variation** to offer alternative wording. You can add up to 20 variations of up to 1,000 bytes each.',
          ] },
          { heading: 'Check the order', text: 'When both replies are enabled, Narrial queues the public reply after Instagram accepts the DM. With only public replies enabled, a matching comment goes straight to the public reply queue, subject to your delay.', note: 'For a public-only rule, remove any promise to check DMs from all your variations. AI public replies are unavailable.' },
        ],
      },
      {
        slug: 'private-reply', title: 'Send a DM with a link',
        intro: 'A comment automation can send one private message to the commenter. Use it for a product page, a size guide or a booking link.',
        sections: [
          { heading: 'Add the destination', steps: [
            'Turn on **Send direct message** and open **Message**. Enter the text that should accompany your links.',
            'Choose **Add website link**. Enter a label of up to 20 characters and the public website address. You can add up to three links.',
            'Check the DM preview. Leave **Reply publicly** off if you only want a private response.',
          ] },
          { heading: 'Stay within the message limit', text: 'The complete outgoing text, including link labels and URLs, must fit within 1,000 bytes. Emoji can use several bytes. Shorten the wording or remove extra links if publishing fails. Comment DMs use plain text without personalization variables or quick replies.' },
          { heading: 'Check the URL', text: 'Narrial upgrades HTTP links to HTTPS and adds HTTPS to bare domains. Test the final address on your phone before publishing. These direct links bypass click tracking, so opens won’t appear in Stats.' },
        ],
      },
      {
        slug: 'delay', title: 'Set a response delay',
        intro: 'Use a short delay when you want a pause between the comment and the first reply.',
        sections: [
          { heading: 'Choose the wait time', text: 'Turn on **Response delay** under **Trigger and public reply**. Enter a whole number in **Wait** and choose **Seconds** or **Minutes**. The range is 1–900 seconds or 1–15 minutes. Turn the switch off to remove the intentional wait.' },
          { heading: 'Check queued replies', text: 'Publish the rule, then look in **Automations** for a queued status after a matching comment. Allow for the configured delay plus processing time. If you send both messages, Instagram must also accept the DM before the public reply is queued.' },
        ],
      },
    ],
  },
  {
    slug: 'messages', title: 'Incoming messages', icon: MessagesSquare,
    description: 'Answer Instagram DMs with keywords and choices.',
    guides: [
      {
        slug: 'create', title: 'Create a chat automation',
        intro: 'Start a conversation when a customer sends a matching Instagram DM. The new draft starts with an exact match for “Hi”.',
        sections: [
          { heading: 'Set the trigger', steps: [
            'Open **New automation → Incoming Messages** and select **Continue setup**.',
            'Name the automation and check the Instagram handle under **Instagram account**.',
            'Choose **Match incoming messages** and enter your keywords. Press **Enter** or a comma after each. Remove “Hi” if you only want specific requests.',
          ] },
          { heading: 'Write the first message', text: 'Replace the greeting under **Message 1**. For a sizing question, ask “Which size chart do you need?” and add choices for the relevant products. Leave room for the choice labels and the prompt that lists them. The complete message must fit within 1,000 bytes.' },
          { heading: 'Test and turn it on', text: 'Select **Test automation**, enter a sample DM and try the suggested choices. Fix any validation messages and wait for the draft to save. Choose **Publish**. Check that the rule is **Live** in Automations.' },
        ],
      },
      {
        slug: 'keywords', title: 'DM keyword matching',
        intro: 'A chat rule can check the entire message, the opening words or any part of the text. This differs from the Exact word option for post comments.',
        sections: [
          { heading: 'Compare the modes', text: 'For the keyword “price”, **Exact match** accepts “price” alone. **Starts with keyword** also accepts “price please”. **Contains keyword** also accepts “What’s the price?”. **Any incoming message** accepts any non-empty message.', demo: 'chat' },
          { heading: 'Handle spelling and case', text: 'Leave **Ignore uppercase and lowercase** checked to treat “PRICE” and “price” the same. Add common spellings as separate keywords. Empty and duplicate entries are ignored. The editor keeps up to 50 keywords of up to 80 characters each.' },
          { heading: 'Check which rule wins', text: 'When starting a new chat automation, Narrial checks exact matches first, then starts-with rules, then contains rules. **Any incoming message** comes last. Only the first matching rule starts.' },
        ],
      },
      {
        slug: 'choices', title: 'Choices and next steps',
        intro: 'Use choices to let customers request another message, visit a website or ask for a person.',
        sections: [
          { heading: 'Build a two-message path', steps: [
            'Write the opening question in **Message 1**. Choose **Add step → Text message** and put your answer in Message 2.',
            'Go back to the first message and choose **Add choice**. Give it a short label such as “Size guide”.',
            'Choose **Continue to step** and select **Message 2**. A choice must lead to a different step.',
          ] },
          { heading: 'Offer other actions', text: 'Choose **Open website** for a public HTTPS URL or **Human assistance** for a handoff. You can add up to 13 choices per message with a maximum of 20 characters per label.' },
          { heading: 'What the customer sees', text: 'Instagram receives the choices as a list at the end of your text. Customers can reply with a label. For example, “Size guide please!” can select “Size guide” if that’s the only matching choice. A single digit from 1 to 9 can also select a choice by position.' },
          { heading: 'Test the conversation', text: 'In **Test automation**, enter a matching DM and select a choice. Check the resulting message or link. Repeat from the first step for each choice, especially after removing or reordering messages.' },
        ],
      },
    ],
  },
  {
    slug: 'stories', title: 'Story replies', icon: CircleDashed,
    description: 'Send automatic DMs in response to Instagram story replies.',
    guides: [
      {
        slug: 'preview', title: 'Publish a story reply',
        intro: 'Send a direct message when someone replies to your Instagram story. You can test the conversation privately before publishing.',
        sections: [
          { heading: 'Choose a story', text: 'Open **New automation → Story Replies**. For **A specific story**, select an active story from the connected account. Choose **Any story** to include future stories as well.' },
          { heading: 'Set up and test your message', steps: [
            'Under **Trigger**, enter **Specific keywords** or choose **Any story reply**.',
            'Write your direct message. You can add a website link or use **Add quick reply** to offer text choices. Write a follow-up for each choice. Customers type the choice to receive the follow-up.',
            'Open the DM preview and enter a sample in **Test a story reply**. Try a matching reply and a nonmatching one.',
            'Select **Publish**. In **Automations**, check that the rule is **Live** and test it by replying to the story from another Instagram account.',
          ], note: 'A matching rule for a specific story takes priority over Any story. If neither matches, your usual incoming message rules can still respond.' },
        ],
      },
      {
        slug: 'drafts', title: 'Reopen a story draft',
        intro: 'Story drafts are saved in the current browser for the workspace. Use the same browser and device when you come back.',
        sections: [
          { heading: 'Find the saved version', text: 'As the owner, open **Automations** with the same Instagram account connected. Look for **Draft on this device, not live** and select the pencil to reopen the editor. If saving failed, choose **Retry save** before leaving.' },
          { heading: 'Replace an expired story', text: 'If the preview has expired, open **Story** and choose another active story or **Any story**. Recheck the trigger and message against the new selection. Clearing browser data can remove the local draft.' },
        ],
      },
    ],
  },
  {
    slug: 'catalog', title: 'Website & catalog', icon: ShoppingBag,
    description: 'Teach Narrial AI about your products and policies.',
    guides: [
      {
        slug: 'connect-website', title: 'Connect your website',
        intro: 'Give the catalog assistant a source for product details and store policies. You decide which findings it can use.',
        sections: [
          { heading: 'Scan your store', steps: [
            'As the owner, open **Home**. Paste the final public HTTPS address of a store you’re authorized to connect. Use the destination URL if the address redirects.',
            'Select **Connect website**. This gives Narrial permission to read public pages and analyze them with the configured AI provider.',
            'Wait for the review screen. If you leave the page, return to Home to check the latest progress.',
          ] },
          { heading: 'Check the evidence', text: 'Open the source links and compare names, prices, stock and variants. Check policy exceptions and delivery areas. Uncheck incomplete or incorrect entries. Select a suggested post or Reel only if it features that exact product.' },
          { heading: 'Approve the selection', text: 'Select **Approve for replies**, then **Test replies & map posts** to preview a customer question. Enabling the assistant is a separate step.', note: 'Approval replaces your previous website selection. Products and policies missing from this scan can be removed. Review partial-scan warnings before approving.' },
        ],
      },
      {
        slug: 'refresh', title: 'Refresh store information',
        intro: 'Website scans capture a point in time. Scan again after changes to stock, prices or policies.',
        sections: [
          { heading: 'Check freshness', text: 'Website product details expire 24 hours after the scan. Website policies and business facts expire after seven days. Approving later does not restart those clocks.' },
          { heading: 'Review a fresh scan', text: 'On **Home**, choose **Scan again**. Compare the new results with the store and choose **Approve for replies**. Until approval, Narrial can use the previous selection while it remains current.' },
          { heading: 'Disconnect a website', text: 'Select **Disconnect website** and review the confirmation. Disconnecting archives the website products and knowledge, removes their mappings and clears the saved scan. Manual entries and merchant feed records remain.' },
        ],
      },
      {
        slug: 'products', title: 'Add products and variants',
        intro: 'On Home, select Open catalog. If you already approved a website, select Test replies & map posts instead.',
        sections: [
          { heading: 'Enter a product', steps: [
            'As the owner, choose **Add product**. Enter its SKU, name, category, currency, purchase URL and source. Check price and availability against that source.',
            'Use **Add variant** for each size, color or shade. The form accepts up to 40 variants. Check each variant’s price, availability and link.',
            'Confirm verification only after checking the facts and URLs. Select **Save product**.',
          ] },
          { heading: 'Import from a product page', text: 'In **Import products from your website**, enter the store or product page URL, confirm authorization and choose **Preview products**. Select items to import for review. Open each imported product with **Edit**, verify the details and save it.' },
          { heading: 'Map the product', text: 'In **Reel and post mappings**, choose the Instagram media, select all the products shown and choose **Save confirmed mapping**. Each save replaces the previous selection for that post. Use **Search catalog** if a product is missing.' },
        ],
      },
      {
        slug: 'feed', title: 'Sync a merchant feed',
        intro: 'If your shop publishes a complete JSON catalog, the workspace owner can refresh up to 50 products in one sync.',
        sections: [
          { heading: 'Prepare the feed', text: 'In **Catalog & knowledge**, open **Sync a merchant product feed**. Expand **Required feed format** for the exact fields. Set **complete** to true and use the real UTC snapshot time in **updatedAt**. Use a public HTTPS endpoint that serves JSON directly. Purchase URLs must share its origin.' },
          { heading: 'Sync the full selection', steps: [
            'Check that the snapshot contains every product you want to keep verified. Enter the **JSON feed URL** without credentials or tokens.',
            'Confirm authorization, choose **Sync product feed** and review the confirmation. Check the results and preview a question about a changed product.',
          ], note: 'Products omitted from the complete feed become unverified. Feed facts expire 24 hours after the snapshot time. Sync again whenever inventory changes.' },
        ],
      },
      {
        slug: 'assistant', title: 'Test the catalog assistant',
        intro: 'Set the language and review preferences, then check how Narrial answers a product question before allowing live replies.',
        sections: [
          { heading: 'Save your business knowledge', text: 'In **Catalog & knowledge**, find **Approved business knowledge**. Then choose Match customer, English, Hindi or Hinglish. Set the tone, sales preferences, handoff instructions and policies. Put the FAQ question on the first line. Choose **Save approved knowledge**.' },
          { heading: 'Preview an answer', text: 'Under **Preview a grounded reply**, enter a **Test inquiry** such as “Price?” and the Instagram media ID of a mapped Reel. Select **Preview reply**. Check the item, price and link. The standard test sends nothing to Instagram. The optional AI provider test can incur usage and allows one attempt per hour.' },
          { heading: 'Choose how to send', text: 'Resolve any missing requirements shown on the page. **Review each reply before sending** is on by default. To allow automatic verified replies, the owner can turn it off and save. Select **Start catalog assistant** and confirm. Use **Pause catalog assistant** to stop it.', note: 'Published chat and comment rules run independently. To stop one of those, pause it in Automations.' },
        ],
      },
    ],
  },
  {
    slug: 'contacts', title: 'Contacts', icon: UsersRound,
    description: 'Find customers, review conversations and export contacts.',
    guides: [
      {
        slug: 'find', title: 'Find a contact',
        intro: 'Look up someone who interacted with your Instagram account, even if all you remember is the Reel they commented on.',
        sections: [
          { heading: 'Narrow the list', text: 'Open **Contacts**. Choose **Commented**, **Sent a DM** or **New this week**. The weekly filter starts at midnight on Monday in your local time. Choose **All** to remove the filter.' },
          { heading: 'Search by source', text: 'Enter a handle, Instagram ID, caption, media ID, Instagram URL or automation name in **Search contacts**. If the username is unavailable, use the ID or source. Clear the search when switching to a different group.' },
        ],
      },
      {
        slug: 'history', title: 'View message history',
        intro: 'The workspace owner can check what a customer sent and which replies Narrial recorded for that conversation.',
        sections: [
          { heading: 'Open the conversation', text: 'Find the person in **Contacts** and choose **Message history** beside their name. Check the handle or Instagram ID before reading the conversation.' },
          { heading: 'Trace a reply', text: 'Find the original comment or DM, then check the reply and its delivery status. Use **Older** and **Newer** to move through longer conversations. If delivery is unconfirmed, check Instagram before you answer manually.' },
        ],
      },
      {
        slug: 'export', title: 'Download a CSV',
        intro: 'Workspace owners can download selected contacts or the current filtered list as narrial-contacts.csv.',
        sections: [
          { heading: 'Choose the rows', steps: [
            'Open **Contacts** and apply a filter or search. Check which people appear.',
            'Select individual rows to export a subset. With no rows selected, the export includes every visible match.',
            'Choose **Download CSV**. If it’s disabled, check your role and confirm there are matching rows and no loading error.',
          ] },
          { heading: 'Read the file', text: 'The CSV includes contact and Instagram IDs, source details, automation name, dates, comment and DM counts, and link opens. To read the actual conversation, use **Message history** in Contacts.' },
        ],
      },
    ],
  },
  {
    slug: 'stats', title: 'Stats & analytics', icon: ChartNoAxesCombined,
    description: 'Understand message counts, link clicks and time saved.',
    guides: [
      {
        slug: 'metrics', title: 'Read your Stats',
        intro: 'Open Stats or choose Full stats on Home. Compare results over 24 hours, 7 days, 30 days or All time.',
        sections: [
          { heading: 'Compare replies and people', text: '**Messages** counts successful replies accepted by the provider. Acceptance does not tell you whether someone read the message. **New contacts** counts people first seen in the period. One customer can receive several replies.' },
          { heading: 'Identify your busiest rule', text: '**Top automation** uses the greatest number of successful replies in the selected period. In **Automations**, a hit records a trigger. A matched reply may still be queued or fail before Instagram accepts it.' },
          { heading: 'Interpret missing values', text: 'A dash can mean the data is unavailable. For instance, the connected data doesn’t provide **Follows**. A missing click rate can mean there were no tracked messages in that period.' },
        ],
      },
      {
        slug: 'clicks', title: 'Link clicks and click rate',
        intro: 'Clicks count eligible opens of tracked links. Click rate measures how many tracked messages received at least one open.',
        sections: [
          { heading: 'Check the link type', text: 'Tracked catalog links pass through Narrial before opening the store page. **Add website link** in a comment automation sends a direct HTTPS address. A customer can open that link without increasing the tracked click count.' },
          { heading: 'Calculate click rate', text: 'Divide the number of tracked messages opened in the selected period by the number of accepted tracked messages sent in that period. Each message counts once in the numerator, even when several links are opened.', note: 'For example, if 2 of 10 tracked messages get an open, the click rate is 20%. Five opens of one of those messages leave that rate unchanged.' },
          { heading: 'Compare with store data', text: 'Known crawlers, prefetch requests and link checks using HEAD are excluded. Opens measure requests to a link. Check your store’s orders to confirm a purchase.' },
        ],
      },
      {
        slug: 'time-saved', title: 'How time saved works',
        intro: 'Home shows an estimate based on successful automated replies during the chosen period.',
        sections: [
          { heading: 'Apply the estimate', text: 'Narrial counts two minutes per automated private reply to a comment and three minutes per automated direct message accepted by Meta. For example, four private comment replies and two DMs give an estimate of 14 minutes.' },
          { heading: 'Check a discrepancy', text: 'Compare the same date range and look at successful replies. Trigger hits, queued actions and failed sends do not earn time. The estimate uses fixed values independent of how long your team takes to type.' },
        ],
      },
    ],
  },
  {
    slug: 'settings', title: 'Account & settings', icon: Settings2,
    description: 'Manage your profile, workspace access and preferences.',
    guides: [
      {
        slug: 'profile', title: 'Update your profile',
        intro: 'Open Settings → Profile to manage the signed-in account and preferences for this device.',
        sections: [
          { heading: 'Edit your details', text: 'Select **Edit** beside **Name** or **Email**. Complete the change in the account window and follow any verification prompt. Return to Profile to check the email verification label.' },
          { heading: 'Change the publish confirmation', text: 'The **Publish success popup** switch controls the confirmation shown after you enable an automation. Narrial saves this choice in your browser. The switch has no effect on delivery.' },
          { heading: 'Sign out', text: 'Select **Log out** to end the session on this device. Manage the Instagram integration separately in **Connected accounts**.' },
        ],
      },
      {
        slug: 'access', title: 'Roles and billing',
        intro: 'If an action is missing, check which workspace and role you’re using first.',
        sections: [
          { heading: 'Check your access', text: 'Open **Settings → Team members** to see your name, workspace and role. Owners can manage the Instagram connection, publish rules and export contacts. Operator and Viewer access is more limited. Invitations and role changes are unavailable on this screen.' },
          { heading: 'Plans and pricing', text: 'Open **Settings → Billing** to see the Free plan. Paid plans and self-service billing are currently unavailable.' },
          { heading: 'Review integrations', text: 'Choose **Settings → Apps → Manage** to open the Instagram connection. Narrial does not currently issue workspace API keys.' },
        ],
      },
      {
        slug: 'delete', title: 'Delete your account',
        intro: 'Permanent account deletion requires a request to Narrial support. To stop automated replies temporarily, pause your rules instead.',
        sections: [
          { heading: 'Disconnect Instagram only', text: 'As the workspace owner, go to **Settings → Connected accounts**. Check the account handle and select **Disconnect**. Review the confirmation. This removes the connection and keeps your Narrial account.' },
          { heading: 'Request permanent deletion', text: 'Open **Settings → Profile → Delete account** and select **Request deletion**. Send the request using your account email. If the mail app doesn’t open, email hello@narrial.com with the subject “Narrial account deletion request”. Opening the email alone does not submit the request.' },
        ],
      },
    ],
  },
  {
    slug: 'troubleshooting', title: 'Troubleshooting', icon: LifeBuoy,
    description: 'Fix connection, publishing and message delivery issues.',
    guides: [
      {
        slug: 'no-trigger', title: 'Automation isn’t triggering',
        intro: 'Start with the status in Automations. A rule that hasn’t matched needs a different fix from a reply waiting for delivery.',
        sections: [
          { heading: 'Check the rule and account', steps: [
            'Check the handle in **Settings → Connected accounts**. If prompted, ask the owner to reconnect Instagram.',
            'In **Automations**, find the rule and verify it is **Live**. Resume it if paused. For a local story draft, open the editor and select **Publish**.',
            'Confirm the event type. A comment on a Reel needs a comment rule. A direct message needs an incoming message rule.',
          ] },
          { heading: 'Reproduce the match', text: 'For comments, check the post selection and test a new top-level comment in Preview. A matching post-specific rule takes priority. For DMs, paste the exact text into **Test automation**. Check punctuation, case and whether **Exact match** expects the whole message.' },
          { heading: 'Check delivery separately', text: 'Save and publish your changes. Look for a new matching interaction. If the status shows **Reply queued**, check the response delay. For a failed or unconfirmed send, review the conversation and Instagram before replying again.' },
        ],
      },
      {
        slug: 'reconnect', title: 'Reconnect Instagram',
        intro: 'If Narrial asks for reauthorization or Instagram access was denied, restore permissions from the workspace that owns the connection.',
        sections: [
          { heading: 'Restore access', steps: [
            'As the owner, open **Settings → Connected accounts**. Select **Reconnect** if shown, or **Connect Instagram** if there is no active connection.',
            'Choose the intended professional account. Review the profile, media, comment, messaging and publishing permissions and approve access.',
            'Return to Connected accounts, verify the handle and check your rules in **Automations**.',
          ] },
          { heading: 'If connection still fails', text: 'If you see “No workspace is assigned to this account”, check the email you used to sign in. For repeated connection errors, send support the error text and reference code if shown. Keep passwords and access tokens private.' },
        ],
      },
      {
        slug: 'publish', title: 'Fix publishing errors',
        intro: 'Use the editor’s validation message to identify which field is blocking publication.',
        sections: [
          { heading: 'Post and Reel comments', text: 'Name the rule, select current media or all posts, and use **Add** for any keyword left in the input. Enable at least one reply. Fill each enabled message and check link labels and addresses. The private message including links must fit in 1,000 bytes.' },
          { heading: 'Incoming messages', text: 'Check the Instagram account, enter text in every step and give each choice a label and a valid destination. Wait for the draft to save before choosing **Publish**. If a rule changed elsewhere, reopen it from Automations and review the latest version.' },
          { heading: 'Story replies', text: 'Check that the selected story is still active and the reply matches the trigger. Test by replying directly to the story. A regular DM or story mention does not trigger this rule.' },
        ],
      },
      {
        slug: 'delivery', title: 'Queued or missing replies',
        intro: 'Check the queue in the workspace sidebar and the latest status under the rule in Automations.',
        sections: [
          { heading: 'Read the queue', text: '**Queued work** is waiting. **Processing** means an action is underway. **Needs attention** flags failures. The count includes pending, processing and failed actions. **All caught up** means none of those remain.' },
          { heading: 'Trace a missing reply', text: 'Check **Response delay** first. For paired comment replies, the public reply waits for the DM to be accepted. For a catalog question, check whether review is required and whether the store facts have expired.' },
          { heading: 'Avoid sending twice', text: 'If the status is **Delivery unconfirmed**, check Instagram before answering again. Owners can also open **Contacts → Message history**. If the issue persists, give support the rule name, approximate time and error text.' },
        ],
      },
      {
        slug: 'scan', title: 'Missing website products',
        intro: 'A store scan reads public HTML. It can miss products behind sign-in, redirects or pages that load the catalog only through JavaScript.',
        sections: [
          { heading: 'Check the address', text: 'Use the final HTTPS address on the same store domain. Check that the page opens publicly and the store allows automated access. Select **Scan again** and read any warnings before approving.' },
          { heading: 'Check coverage and stock', text: 'A scan reads up to 20 pages and keeps up to 50 products. An ambiguous price or stock level can remain unknown. For missing items, use **Add product** or supply a complete merchant feed. Avoid creating multiple entries for the same item.' },
          { heading: 'Check the answer', text: 'Confirm the latest scan is approved and product details are less than 24 hours old. Review **Reel and post mappings**, then use **Preview reply** with the relevant media ID to check the result.' },
        ],
      },
    ],
  },
]
