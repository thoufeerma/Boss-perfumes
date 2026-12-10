<?php
/**
 * Plugin Name: Boss About Page
 * Description: Edit the storefront's About Us page (www.bossperfumes.com/about-us) in English and Arabic: intro, story, reasons to shop, store photos, visit details and closing call to action. Adds an "About Us" menu.
 * Version:     1.0.0
 * Author:      Boss Perfumes
 * Requires at least: 6.0
 * Requires PHP: 7.4
 *
 * The Next.js storefront reads GET /wp-json/boss/v1/about and refreshes about once a minute.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'BOSS_ABOUT_OPTION', 'boss_about_page' );
define( 'BOSS_ABOUT_VALUE_COUNT', 4 );
define( 'BOSS_ABOUT_MAX_GALLERY', 24 );

/* -------------------------------------------------------------------------
 * Content model. Every text has an English and an Arabic version; an empty
 * Arabic text falls back to English on the storefront.
 * ---------------------------------------------------------------------- */

/** Text fields: key => [label, type, help]. type: text | textarea. */
function boss_about_text_fields() {
	$fields = array(
		'hero_eyebrow'    => array( 'Small label above the heading', 'text', '' ),
		'hero_heading'    => array( 'Heading', 'text', '' ),
		'hero_intro'      => array( 'Introduction', 'textarea', '' ),
		'story_heading'   => array( 'Heading', 'text', '' ),
		'story_body'      => array( 'Text', 'textarea', 'Leave an empty line between paragraphs.' ),
		'values_heading'  => array( 'Heading', 'text', '' ),
		'gallery_heading' => array( 'Heading', 'text', '' ),
		'visit_heading'   => array( 'Heading', 'text', '' ),
		'visit_text'      => array( 'Text', 'textarea', '' ),
		'visit_address'   => array( 'Address', 'textarea', 'One line per row.' ),
		'visit_hours'     => array( 'Opening hours (optional)', 'textarea', 'One line per row, e.g. "Every day: 10:00 AM – 11:00 PM". Leave empty to hide.' ),
		'cta_heading'     => array( 'Heading', 'text', '' ),
		'cta_text'        => array( 'Text', 'textarea', '' ),
		'cta_button'      => array( 'Button text', 'text', '' ),
	);
	for ( $i = 1; $i <= BOSS_ABOUT_VALUE_COUNT; $i++ ) {
		$fields[ "value{$i}_title" ] = array( "Reason {$i}: title", 'text', '' );
		$fields[ "value{$i}_text" ]  = array( "Reason {$i}: text", 'textarea', 'Leave the title empty to hide this reason.' );
	}
	return $fields;
}

/** The content the page starts with (matches the storefront's built-in text). */
function boss_about_defaults() {
	$t = array(
		'hero_eyebrow'    => array( 'About Us', 'من نحن' ),
		'hero_heading'    => array( 'Fragrance, Thoughtfully Chosen', 'عطور مختارة بعناية' ),
		'hero_intro'      => array(
			'Boss Perfumes is a Dubai fragrance house by Boss General Trading L.L.C. From our store in Deira and our online boutique, we bring you authentic perfumes from the world\'s most loved fragrance houses.',
			'بوس للعطور دار عطور في دبي تابعة لشركة بوس للتجارة العامة ذ.م.م. من متجرنا في ديرة ومتجرنا الإلكتروني، نقدّم لك عطوراً أصلية من أشهر دور العطور في العالم.',
		),
		'story_heading'   => array( 'Our Story', 'قصتنا' ),
		'story_body'      => array(
			"Boss Perfumes began with a simple belief: a fragrance is personal, and choosing one should feel personal too. From our store in the heart of Deira, Dubai, we have built a collection that brings together iconic designer houses, celebrated Arabian perfumers and niche discoveries.\n\nEvery bottle we sell is genuine, sourced from trusted suppliers and stored with care. Whether you visit us in store or shop online, our team is here to help you find a scent that feels like yours.",
			"بدأت بوس للعطور بفكرة بسيطة: العطر شيء شخصي، واختياره يجب أن يكون تجربة شخصية أيضاً. من متجرنا في قلب ديرة بدبي، بنينا مجموعة تجمع بين دور العطور العالمية الشهيرة وصنّاع العطور العربية المميزين واكتشافات العطور النيش.\n\nكل عطر نبيعه أصلي، نحصل عليه من موردين موثوقين ونحفظه بعناية. سواء زرتنا في المتجر أو تسوّقت عبر الإنترنت، فريقنا هنا ليساعدك في العثور على العطر الذي يشبهك.",
		),
		'values_heading'  => array( 'Why Shop With Us', 'لماذا تتسوّق معنا' ),
		'value1_title'    => array( 'Authentic Fragrances', 'عطور أصلية' ),
		'value1_text'     => array( 'Every perfume is genuine and comes from trusted suppliers.', 'كل عطر أصلي ويأتي من موردين موثوقين.' ),
		'value2_title'    => array( 'A Curated Collection', 'مجموعة مختارة' ),
		'value2_text'     => array( 'Designer, Arabian and niche houses, chosen for their quality and character.', 'دور عطور عالمية وعربية ونيش، مختارة لجودتها وطابعها المميز.' ),
		'value3_title'    => array( 'Expert Guidance', 'استشارة متخصصة' ),
		'value3_text'     => array( 'Our fragrance team helps you discover scents by notes, mood and occasion.', 'يساعدك فريقنا في اكتشاف العطور حسب المكونات والمزاج والمناسبة.' ),
		'value4_title'    => array( 'Delivery Across the UAE', 'توصيل في جميع أنحاء الإمارات' ),
		'value4_text'     => array( 'Order online and receive your fragrance at your door, anywhere in the UAE.', 'اطلب عبر الإنترنت واستلم عطرك عند باب منزلك في أي مكان في الإمارات.' ),
		'gallery_heading' => array( 'Inside Our Store', 'داخل متجرنا' ),
		'visit_heading'   => array( 'Visit Us Today', 'زورونا اليوم' ),
		'visit_text'      => array(
			'Discover your signature scent in person. Our fragrance experts are ready to guide you through our exclusive collections.',
			'اكتشف عطرك المميز شخصياً. خبراء العطور لدينا مستعدون لإرشادك عبر مجموعاتنا الحصرية.',
		),
		'visit_address'   => array(
			"Shop No: 11 & 12, Al Zarouni Building\nNear Kuwait Mosque, Al Dhagaya Street\nDeira, Dubai, United Arab Emirates\nP.O. Box: 81130",
			"محل رقم 11 و12، بناية الزروني\nبالقرب من مسجد الكويت، شارع الضغاية\nديرة، دبي، الإمارات العربية المتحدة\nص.ب: 81130",
		),
		'visit_hours'     => array( '', '' ),
		'cta_heading'     => array( 'Find Your Signature Scent', 'اكتشف عطرك المميز' ),
		'cta_text'        => array( 'Explore our collections of designer, Arabian and niche fragrances.', 'استكشف مجموعاتنا من العطور العالمية والعربية والنيش.' ),
		'cta_button'      => array( 'Shop the Collection', 'تسوّق المجموعة' ),
	);

	$defaults = array();
	foreach ( $t as $key => $pair ) {
		$defaults[ $key . '_en' ] = $pair[0];
		$defaults[ $key . '_ar' ] = $pair[1];
	}
	return array_merge( $defaults, array(
		'hero_image'     => 0,
		'story_image'    => 0,
		'gallery_images' => '',
		'visit_phone'    => '+971 54 555 9023',
		'visit_email'    => 'Bossgen@emirates.net.ae',
		'visit_map_url'  => 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3607.9625681677812!2d55.30117320000001!3d25.271844599999998!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3e5f5cbc0000002f%3A0xa5b5c5cb81e6772e!2sBOSS%20GENERAL%20TRADING%20(L.L.C)!5e0!3m2!1sen!2sin!4v1785224476220!5m2!1sen!2sin',
		'cta_link'       => '/collections',
	) );
}

/** Saved content, with defaults for anything never saved. */
function boss_about_get() {
	$saved = get_option( BOSS_ABOUT_OPTION, array() );
	return wp_parse_args( is_array( $saved ) ? $saved : array(), boss_about_defaults() );
}

register_activation_hook( __FILE__, function () {
	add_option( BOSS_ABOUT_OPTION, boss_about_defaults(), '', false );
} );

/* ------------------------------ Sanitizing ----------------------------- */

/** "/path", "https://..." or "" (no link). Other schemes are refused. */
function boss_about_normalize_link( $raw ) {
	$raw = trim( (string) $raw );
	if ( '' === $raw ) {
		return '';
	}
	if ( preg_match( '#^https?://#i', $raw ) ) {
		return esc_url_raw( $raw, array( 'http', 'https' ) );
	}
	if ( preg_match( '#^[a-z][a-z0-9+.-]*:#i', $raw ) ) {
		return '';
	}
	return preg_replace( '#[\s<>"\']#', '', '/' . ltrim( $raw, '/' ) );
}

/** Accepts the "src" of a Google Maps embed, or a whole <iframe> pasted from Google Maps. */
function boss_about_normalize_map( $raw ) {
	$raw = trim( (string) $raw );
	if ( preg_match( '#src=["\']([^"\']+)["\']#i', $raw, $m ) ) {
		$raw = html_entity_decode( $m[1] );
	}
	return preg_match( '#^https://(www\.)?google\.[a-z.]+/maps/embed\?#i', $raw ) ? esc_url_raw( $raw, array( 'https' ) ) : '';
}

function boss_about_image_id( $raw ) {
	$id = absint( $raw );
	return ( $id && wp_attachment_is_image( $id ) ) ? $id : 0;
}

/* ------------------------------ Admin page ----------------------------- */

add_action( 'admin_menu', function () {
	add_menu_page( 'About Us page', 'About Us', 'edit_pages', 'boss-about-page', 'boss_about_render_page', 'dashicons-groups', 22 );
} );

add_action( 'admin_post_boss_about_save', function () {
	if ( ! current_user_can( 'edit_pages' ) ) {
		wp_die( 'You are not allowed to edit the About Us page.' );
	}
	check_admin_referer( 'boss_about_save', 'boss_about_nonce' );

	$in   = wp_unslash( $_POST );
	$data = array();

	if ( ! empty( $in['boss_about_reset'] ) ) {
		$data = boss_about_defaults();
	} else {
		foreach ( boss_about_text_fields() as $key => $field ) {
			foreach ( array( 'en', 'ar' ) as $lang ) {
				$name          = "{$key}_{$lang}";
				$value         = isset( $in[ $name ] ) ? (string) $in[ $name ] : '';
				$data[ $name ] = 'textarea' === $field[1] ? sanitize_textarea_field( $value ) : sanitize_text_field( $value );
			}
		}
		$data['hero_image']  = boss_about_image_id( $in['hero_image'] ?? 0 );
		$data['story_image'] = boss_about_image_id( $in['story_image'] ?? 0 );

		$gallery = array();
		foreach ( explode( ',', (string) ( $in['gallery_images'] ?? '' ) ) as $raw_id ) {
			$id = boss_about_image_id( $raw_id );
			if ( $id && ! in_array( $id, $gallery, true ) ) {
				$gallery[] = $id;
			}
		}
		$data['gallery_images'] = implode( ',', array_slice( $gallery, 0, BOSS_ABOUT_MAX_GALLERY ) );

		$data['visit_phone']   = sanitize_text_field( $in['visit_phone'] ?? '' );
		$data['visit_email']   = sanitize_email( $in['visit_email'] ?? '' );
		$data['visit_map_url'] = boss_about_normalize_map( $in['visit_map_url'] ?? '' );
		$data['cta_link']      = boss_about_normalize_link( $in['cta_link'] ?? '' );
	}

	update_option( BOSS_ABOUT_OPTION, $data, false );
	wp_safe_redirect( add_query_arg( array( 'page' => 'boss-about-page', 'saved' => ! empty( $in['boss_about_reset'] ) ? 'reset' : '1' ), admin_url( 'admin.php' ) ) );
	exit;
} );

/** One row with the English and Arabic versions of a text side by side. */
function boss_about_text_row( $key, $field, $data ) {
	list( $label, $type, $help ) = $field;
	echo '<tr><th scope="row">' . esc_html( $label ) . '</th>';
	foreach ( array( 'en' => 'ltr', 'ar' => 'rtl' ) as $lang => $dir ) {
		$name  = "{$key}_{$lang}";
		$value = (string) $data[ $name ];
		echo '<td style="width:42%">';
		if ( 'textarea' === $type ) {
			echo '<textarea name="' . esc_attr( $name ) . '" dir="' . $dir . '" rows="' . ( 'story_body' === $key ? 9 : 4 ) . '" class="large-text">' . esc_textarea( $value ) . '</textarea>';
		} else {
			echo '<input type="text" name="' . esc_attr( $name ) . '" dir="' . $dir . '" value="' . esc_attr( $value ) . '" class="large-text">';
		}
		echo '</td>';
	}
	echo '</tr>';
	if ( $help ) {
		echo '<tr><td></td><td colspan="2" style="padding-top:0"><span class="description">' . esc_html( $help ) . '</span></td></tr>';
	}
}

function boss_about_image_row( $name, $label, $help, $id ) {
	$url = $id ? wp_get_attachment_image_url( $id, 'medium_large' ) : '';
	?>
	<tr><th scope="row"><?php echo esc_html( $label ); ?></th><td colspan="2">
		<div class="boss-about-picker">
			<input type="hidden" name="<?php echo esc_attr( $name ); ?>" value="<?php echo esc_attr( $id ? $id : '' ); ?>">
			<div class="boss-about-preview" style="margin-bottom:8px;<?php echo $url ? '' : 'display:none;'; ?>"><img src="<?php echo esc_url( $url ); ?>" alt="" style="max-width:420px;max-height:240px;border:1px solid #dcdcde;display:block"></div>
			<button type="button" class="button boss-about-choose">Choose image</button>
			<button type="button" class="button-link-delete boss-about-remove" style="margin-left:8px;<?php echo $url ? '' : 'display:none;'; ?>">Remove</button>
			<p class="description"><?php echo esc_html( $help ); ?></p>
		</div>
	</td></tr>
	<?php
}

function boss_about_section( $title, $intro ) {
	echo '<h2 style="margin-top:36px;padding-top:20px;border-top:1px solid #dcdcde">' . esc_html( $title ) . '</h2>';
	if ( $intro ) {
		echo '<p class="description">' . esc_html( $intro ) . '</p>';
	}
	echo '<table class="form-table" role="presentation"><thead><tr><th></th><th>English</th><th>العربية (Arabic)</th></tr></thead><tbody>';
}

function boss_about_render_page() {
	if ( ! current_user_can( 'edit_pages' ) ) {
		return;
	}
	$data   = boss_about_get();
	$fields = boss_about_text_fields();
	$row    = function ( $key ) use ( $fields, $data ) {
		boss_about_text_row( $key, $fields[ $key ], $data );
	};
	?>
	<div class="wrap">
		<h1>About Us page</h1>
		<p>Shown at <a href="https://www.bossperfumes.com/about-us" target="_blank" rel="noopener">www.bossperfumes.com/about-us</a>. Changes appear on the site within about a minute. If an Arabic text is empty, the Arabic site shows the English one.</p>
		<?php if ( isset( $_GET['saved'] ) ) : ?>
			<div class="notice notice-success is-dismissible"><p><?php echo 'reset' === $_GET['saved'] ? 'The original content has been restored.' : 'Saved. The website updates within about a minute.'; ?></p></div>
		<?php endif; ?>

		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="boss_about_save">
			<?php wp_nonce_field( 'boss_about_save', 'boss_about_nonce' ); ?>

			<?php boss_about_section( '1. Top of the page', 'The large opening section with a background photo.' ); ?>
			<?php $row( 'hero_eyebrow' ); $row( 'hero_heading' ); $row( 'hero_intro' ); ?>
			<?php boss_about_image_row( 'hero_image', 'Background photo', 'Wide photo, about 1920 × 1000 px. If empty, a photo of the store is used.', (int) $data['hero_image'] ); ?>
			</tbody></table>

			<?php boss_about_section( '2. Our story', 'Text with a photo beside it.' ); ?>
			<?php $row( 'story_heading' ); $row( 'story_body' ); ?>
			<?php boss_about_image_row( 'story_image', 'Photo', 'Portrait or square photo, about 1200 × 1400 px. If empty, a photo of the store is used.', (int) $data['story_image'] ); ?>
			</tbody></table>

			<?php boss_about_section( '3. Reasons to shop with us', 'Up to four short points shown as cards.' ); ?>
			<?php
			$row( 'values_heading' );
			for ( $i = 1; $i <= BOSS_ABOUT_VALUE_COUNT; $i++ ) {
				$row( "value{$i}_title" );
				$row( "value{$i}_text" );
			}
			?>
			</tbody></table>

			<?php boss_about_section( '4. Store photos', 'A row of photos visitors can scroll through.' ); ?>
			<?php $row( 'gallery_heading' ); ?>
			<tr><th scope="row">Photos</th><td colspan="2">
				<div class="boss-about-gallery">
					<input type="hidden" name="gallery_images" value="<?php echo esc_attr( $data['gallery_images'] ); ?>">
					<div class="boss-about-thumbs" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
						<?php
						foreach ( array_filter( array_map( 'absint', explode( ',', (string) $data['gallery_images'] ) ) ) as $gid ) {
							echo wp_get_attachment_image( $gid, 'thumbnail', false, array( 'style' => 'width:96px;height:96px;object-fit:cover;border:1px solid #dcdcde' ) );
						}
						?>
					</div>
					<button type="button" class="button boss-about-gallery-choose">Choose photos</button>
					<button type="button" class="button-link-delete boss-about-gallery-clear" style="margin-left:8px">Clear</button>
					<p class="description">Select several photos at once (hold Ctrl, or ⌘ on a Mac). They show in the order selected. If empty, the current store photos are used.</p>
				</div>
			</td></tr>
			</tbody></table>

			<?php boss_about_section( '5. Visit us', 'Address, contact details and map.' ); ?>
			<?php $row( 'visit_heading' ); $row( 'visit_text' ); $row( 'visit_address' ); $row( 'visit_hours' ); ?>
			<tr><th scope="row">Phone (optional)</th><td colspan="2"><input type="text" name="visit_phone" value="<?php echo esc_attr( $data['visit_phone'] ); ?>" class="regular-text" placeholder="+971 54 555 9023"></td></tr>
			<tr><th scope="row">Email (optional)</th><td colspan="2"><input type="email" name="visit_email" value="<?php echo esc_attr( $data['visit_email'] ); ?>" class="regular-text"></td></tr>
			<tr><th scope="row">Google Map</th><td colspan="2"><textarea name="visit_map_url" rows="3" class="large-text" dir="ltr"><?php echo esc_textarea( $data['visit_map_url'] ); ?></textarea>
				<p class="description">In Google Maps: Share → Embed a map → Copy HTML, then paste it here. Leave empty to hide the map.</p></td></tr>
			</tbody></table>

			<?php boss_about_section( '6. Closing call to action', 'The last section, with a button.' ); ?>
			<?php $row( 'cta_heading' ); $row( 'cta_text' ); $row( 'cta_button' ); ?>
			<tr><th scope="row">Button link</th><td colspan="2"><input type="text" name="cta_link" value="<?php echo esc_attr( $data['cta_link'] ); ?>" class="regular-text" placeholder="/collections">
				<p class="description">A page on the store, e.g. <code>/collections</code>, <code>/brands</code>, <code>/collections/luxury</code>. Leave empty to hide the button.</p></td></tr>
			</tbody></table>

			<p class="submit" style="display:flex;gap:16px;align-items:center">
				<?php submit_button( 'Save changes', 'primary', 'submit', false ); ?>
				<label><input type="checkbox" name="boss_about_reset" value="1"> Restore the original content instead (discards all changes)</label>
			</p>
		</form>
	</div>
	<?php
}

/* Media library pickers. */
add_action( 'admin_enqueue_scripts', function ( $hook ) {
	if ( 'toplevel_page_boss-about-page' !== $hook ) {
		return;
	}
	wp_enqueue_media();
	wp_add_inline_script( 'media-editor', <<<'JS'
jQuery(function ($) {
	$('.boss-about-picker').each(function () {
		var box = $(this), input = box.find('input[type=hidden]'), preview = box.find('.boss-about-preview'),
			img = preview.find('img'), remove = box.find('.boss-about-remove'), frame;
		box.find('.boss-about-choose').on('click', function (e) {
			e.preventDefault();
			if (!frame) {
				frame = wp.media({ title: 'Choose photo', library: { type: 'image' }, button: { text: 'Use this photo' }, multiple: false });
				frame.on('select', function () {
					var a = frame.state().get('selection').first().toJSON();
					input.val(a.id); img.attr('src', (a.sizes && a.sizes.medium_large ? a.sizes.medium_large : a).url); preview.show(); remove.show();
				});
			}
			frame.open();
		});
		remove.on('click', function (e) { e.preventDefault(); input.val(''); img.attr('src', ''); preview.hide(); remove.hide(); });
	});
	$('.boss-about-gallery').each(function () {
		var box = $(this), input = box.find('input[type=hidden]'), thumbs = box.find('.boss-about-thumbs'), frame;
		box.find('.boss-about-gallery-choose').on('click', function (e) {
			e.preventDefault();
			if (!frame) {
				frame = wp.media({ title: 'Choose store photos', library: { type: 'image' }, button: { text: 'Use these photos' }, multiple: 'add' });
				frame.on('select', function () {
					var ids = [];
					thumbs.empty();
					frame.state().get('selection').each(function (m) {
						var a = m.toJSON();
						ids.push(a.id);
						$('<img>').attr('src', (a.sizes && a.sizes.thumbnail ? a.sizes.thumbnail : a).url)
							.css({ width: 96, height: 96, objectFit: 'cover', border: '1px solid #dcdcde' }).appendTo(thumbs);
					});
					input.val(ids.join(','));
				});
			}
			frame.open();
		});
		box.find('.boss-about-gallery-clear').on('click', function (e) { e.preventDefault(); input.val(''); thumbs.empty(); });
	});
});
JS
	);
} );

/* -------------------------------------------------------------------------
 * Public, read-only REST endpoint for the storefront.
 * ---------------------------------------------------------------------- */

function boss_about_image_json( $id, $size ) {
	$id = (int) $id;
	if ( ! $id ) {
		return null;
	}
	$src = wp_get_attachment_image_src( $id, $size );
	if ( ! $src ) {
		return null;
	}
	return array(
		'url'    => $src[0],
		'width'  => (int) $src[1],
		'height' => (int) $src[2],
		'alt'    => (string) get_post_meta( $id, '_wp_attachment_image_alt', true ),
	);
}

add_action( 'rest_api_init', function () {
	register_rest_route( 'boss/v1', '/about', array(
		'methods'             => 'GET',
		'permission_callback' => '__return_true',
		'callback'            => function () {
			$d = boss_about_get();
			$t = function ( $key ) use ( $d ) {
				return array( 'en' => (string) $d[ "{$key}_en" ], 'ar' => (string) $d[ "{$key}_ar" ] );
			};

			$values = array();
			for ( $i = 1; $i <= BOSS_ABOUT_VALUE_COUNT; $i++ ) {
				$values[] = array( 'title' => $t( "value{$i}_title" ), 'text' => $t( "value{$i}_text" ) );
			}

			$gallery = array();
			foreach ( array_filter( array_map( 'absint', explode( ',', (string) $d['gallery_images'] ) ) ) as $gid ) {
				$img = boss_about_image_json( $gid, 'large' );
				if ( $img ) {
					$gallery[] = $img;
				}
			}

			$response = rest_ensure_response( array(
				'hero'    => array( 'eyebrow' => $t( 'hero_eyebrow' ), 'heading' => $t( 'hero_heading' ), 'intro' => $t( 'hero_intro' ), 'image' => boss_about_image_json( $d['hero_image'], 'full' ) ),
				'story'   => array( 'heading' => $t( 'story_heading' ), 'body' => $t( 'story_body' ), 'image' => boss_about_image_json( $d['story_image'], 'large' ) ),
				'values'  => array( 'heading' => $t( 'values_heading' ), 'items' => $values ),
				'gallery' => array( 'heading' => $t( 'gallery_heading' ), 'images' => $gallery ),
				'visit'   => array(
					'heading' => $t( 'visit_heading' ),
					'text'    => $t( 'visit_text' ),
					'address' => $t( 'visit_address' ),
					'hours'   => $t( 'visit_hours' ),
					'phone'   => (string) $d['visit_phone'],
					'email'   => (string) $d['visit_email'],
					'map_url' => (string) $d['visit_map_url'],
				),
				'cta'     => array( 'heading' => $t( 'cta_heading' ), 'text' => $t( 'cta_text' ), 'button' => $t( 'cta_button' ), 'link' => (string) $d['cta_link'] ),
			) );
			$response->header( 'Cache-Control', 'public, max-age=60' );
			return $response;
		},
	) );
} );
