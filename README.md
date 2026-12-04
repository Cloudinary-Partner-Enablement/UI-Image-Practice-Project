# Meadowlane Image practice project (UI version)

In this project you set up image delivery for a customer, the way you would in a real implementation, using the Cloudinary web interface. You will explore the product library that setup uploads and tags for you, build a square card look, save it as a named transformation, optimize images for phones, offer several image sizes, add a logo and a sale badge, generate a product gallery, and repair a broken URL.

You do your work in the Media Library, the Studio, and the Console. You copy the URLs and code that you build into two small files in the project folder, `answers.txt` and `product.html`. When you finish, a Node.js check script reads your account and your files, requests your URLs, and confirms that they return the right images. You then submit the script's results file and your project files.

**Time:** about 58 minutes (52 minutes of steps plus about 6 to run the check and submit).

**You will need:** your partner demo account and its API credentials (the `CLOUDINARY_URL`), Node.js 18 or later (only to run the check), and the project files in this repository.

**Skills practiced:** the Media Library, tagging, cropping and gravity, named transformations, `f_auto` and `q_auto`, responsive image sizes, overlays, the Product Gallery, and troubleshooting with the X-Cld-Error header.

## Scenario

Meadowlane is an ecommerce retailer that sells outdoor gear and home goods through its online store. Its product pages are slow on phones. The images are large, cropped inconsistently, and delivered in one size to every device. The Fall Sale also starts in three weeks, and the sale items need a promotional version of each image.

Meadowlane has asked your team to set up its image delivery so that:

1. Every product image shows in the same square card, whatever the original shape.
2. The card look is saved once, so the developers do not copy long URLs.
3. Images are as small as they can be without looking worse.
4. Phones, tablets, and desktops each get a fitting size.
5. Fall Sale images carry the Meadowlane logo and a Fall Sale badge.
6. Each product page shows its images in a gallery.

## Project files and assets

The setup script in step 1 uploads these photos for you, using the links below. They are shared with the DAM and Video practice projects, which use the same folders and the same file names, so anything already in your account from a previous project is kept and not uploaded twice. Each asset's public ID is its file name without the extension (for example `OUT-1001`). The links are also here in case a download fails: save the photo in a `photos` folder in the project files with the file name shown, and run setup again.

| Item | File | Public ID | Asset folder | Link | In the Fall Sale |
|---|---|---|---|---|---|
| Trail tent | OUT-1001.jpg | OUT-1001 | Products/Outdoor | [tent-4108274_1280.jpg](https://cdn.pixabay.com/photo/2019/04/06/20/31/tent-4108274_1280.jpg) | Yes |
| Daypack | OUT-1002.jpg | OUT-1002 | Products/Outdoor | [backpack-3369137_1280.jpg](https://cdn.pixabay.com/photo/2018/05/02/17/21/backpack-3369137_1280.jpg) | Yes |
| Camp lantern | OUT-1003.jpg | OUT-1003 | Products/Outdoor | [lantern-6655151_1280.jpg](https://cdn.pixabay.com/photo/2021/09/25/14/52/lantern-6655151_1280.jpg) | No |
| Insulated bottle | OUT-1004.jpg | OUT-1004 | Products/Outdoor | [jug-3638398_1280.jpg](https://cdn.pixabay.com/photo/2018/08/28/20/21/jug-3638398_1280.jpg) | No |
| Wool throw | HOM-2001.jpg | HOM-2001 | Products/Home | [06-13-17-18_1280.jpg](https://cdn.pixabay.com/photo/2026/04/21/06/13/06-13-17-18_1280.jpg) | Yes |
| Stoneware mug | HOM-2002.jpg | HOM-2002 | Products/Home | [mug-363147_1280.jpg](https://cdn.pixabay.com/photo/2014/06/06/03/25/mug-363147_1280.jpg) | Yes |
| Wall clock | HOM-2003.jpg | HOM-2003 | Products/Home | [clock-1767616_1280.jpg](https://cdn.pixabay.com/photo/2016/10/24/23/40/clock-1767616_1280.jpg) | No |
| Linen cushion | HOM-2004.jpg | HOM-2004 | Products/Home | [pillow-791957_1280.jpg](https://cdn.pixabay.com/photo/2015/05/31/14/35/pillow-791957_1280.jpg) | No |
| Meadowlane logo | logo.png | logo | Brand | Included in the project files (`assets/logo.png`) | Overlay only |

## Step-by-step instructions

Keep the exact names below. The check script looks for them. Your answers go in `answers.txt`, one per line, after their label, like this:

```
card: https://res.cloudinary.com/your-cloud/image/upload/c_fill,g_auto,h_800,w_800/OUT-1001.jpg
```

| # | Step | What to do | Where to look | Time |
|---|---|---|---|---|
| 1 | Get set up | Download and unzip the project files. In a terminal in that folder, run `npm install`, set your credentials (`export CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME`, or use `set` on Windows), then run `npm run setup`. The setup script uploads the eight product photos and the logo to the right folders with the tag `meadowlane-product`, skips anything already in your account from a previous project, and creates `broken-url.txt` for step 9. If a photo does not download, save it in a `photos` folder with the file name from the table above and run setup again. You do everything else in the Cloudinary web interface. | [Node.js SDK](https://cloudinary.com/documentation/node_integration): "Configure" section, setting the required configuration parameters | 6 min |
| 2 | Explore the Media Library | Setup uploaded your assets. Open the Media Library and find the eight product photos in **Products/Outdoor** and **Products/Home** and the logo in **Brand**. Filter by the tag `meadowlane-product` to see the eight photos together. Open the Trail tent (OUT-1001), note its public ID, and open its delivery URL in a new browser tab. If anything is missing, run `npm run setup` again. | [Managing individual assets](https://cloudinary.com/documentation/dam_manage_individual_assets): "Asset operations"; [Uploading and storing assets](https://cloudinary.com/documentation/dam_upload_store_assets): "Media Library Upload widget" | 3 min |
| 3 | Build the square card | Every product image must show in the same square card. In the Console, open the Studio (the Transformation Builder) and choose the Trail tent (OUT-1001). Resize it to 800 by 800 pixels with the Fill crop and automatic gravity, so the product stays in view. Copy the delivery URL and paste it after `card:` in `answers.txt`. | [Automatic gravity](https://cloudinary.com/documentation/image_automatic_gravity): "Automatic gravity with the fill mode" | 6 min |
| 4 | Save the card as a named transformation | Developers should not copy long URLs. Save the card look as a named transformation called `meadowlane_product_card`. Do not include automatic format or quality in it. Then build a URL for the Daypack (OUT-1002) that uses the name, and paste it after `named:` in `answers.txt`. | [Named transformations](https://cloudinary.com/documentation/named_transformations): "Create a named transformation in the Console Studio" and "Named transformation examples" | 7 min |
| 5 | Optimize for phones | Phones are slow. For the Camp lantern (OUT-1003), use your named transformation and then add automatic format and automatic quality after it. Paste the URL after `optimized:` in `answers.txt`. | [Image optimization](https://cloudinary.com/documentation/image_optimization): "Automatic format selection (f_auto)" and "Automatic quality selection (q_auto)"; [Named transformations](https://cloudinary.com/documentation/named_transformations): "Limitations of named transformations" | 5 min |
| 6 | Offer several sizes | Phones, tablets, and desktops each need a fitting size. For the Insulated bottle (OUT-1004), build three URLs that deliver the image at 400, 800, and 1200 pixels wide. Paste them after `size-400:`, `size-800:`, and `size-1200:` in `answers.txt`. | [Responsive images](https://cloudinary.com/documentation/responsive_html): "Responsive images using srcset, sizes and dynamic transformations" | 5 min |
| 7 | Build the Fall Sale version | The Fall Sale needs a promotional version. For the Trail tent (OUT-1001), start from the card look, then add the Meadowlane logo as an image overlay in the bottom-right corner and a text overlay reading **Fall Sale** in the top-left corner. Paste the URL after `sale:` in `answers.txt`. | [Layers](https://cloudinary.com/documentation/layers): "Image overlays" and "Text overlays" | 8 min |
| 8 | Add the product gallery | Each product page shows its images in a gallery. First, in the Apps marketplace, search for Product Gallery and click Enable. Then, in the Console, go to **Settings > Security > Restricted media types** and clear the **Resource List** checkbox. Then, in the Media Library, select the eight photos tagged `meadowlane-product` and choose **Generate Product Gallery** in the asset toolbar. Set the thumbnails style, copy the code it gives you, and paste it into `product.html`, replacing the comment. | [Product Gallery](https://cloudinary.com/documentation/product_gallery): "Generating Product Gallery code for Media Library assets" and "Prerequisite: Make sure client side asset lists are enabled" | 8 min |
| 9 | Repair the broken URL | The developers report that one card URL shows a broken image. Open the URL in `broken-url.txt` in your browser, open the developer tools, and read the X-Cld-Error response header on the Network tab. Paste its message after `cause:` in `answers.txt`. Then paste a repaired URL after `fixed:`. | [Troubleshooting transformation errors](https://cloudinary.com/documentation/ts_troubleshooting_image_transformation_errors): "How to inspect errors manually" | 4 min |
| 10 | Run the check and submit | Run `node check.js`. Fix anything marked with a cross and run it again. When you are satisfied, submit `results.json` and your project files as directed by your Cloudinary contact. | n/a | 6 min |

## Running the check script

Run `node check.js` from the project folder. It uses the `CLOUDINARY_URL` in your environment, reads your account and `answers.txt`, requests the URLs you saved, and prints each step as pass or fail with a short explanation of anything missing. Run it after each step, not only at the end. The script only reads from your account and never changes it. It never prints your API secret.

If the script can't connect, check that `CLOUDINARY_URL` is set in the same terminal.

Requires Node 18 or later. Results are written to `results.json`.
