<?php
/**
 * Plugin Name: Boss Hero Banner
 * Description: Controls the storefront homepage hero. Keep the split hero (text left, image right), show full-width clickable banner slides, or hide the hero. Adds a "Hero Banner" menu.
 * Version:     1.0.0
 * Author:      Boss Perfumes
 * Requires at least: 6.0
 * Requires PHP: 7.4
 *
 * The Next.js storefront reads GET /wp-json/boss/v1/hero and refreshes about once a minute.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'BOSS_HERO_POST_TYPE', 'boss_hero_slide' );
define( 'BOSS_HERO_OPTION_GROUP', 'boss_hero_settings' );
define( 'BOSS_HERO_MAX_SLIDES', 20 );

/* -------------------------------------------------------------------------
 * Slides: a private post type. Title = internal name, "Order" = position,
 * Publish = visible, Draft / Trash = hidden. WordPress scheduling also works
 * (set a future publish date to start a banner on a given day).
 * ---------------------------------------------------------------------- */

add_action( 'init', function () {
	register_post_type( BOSS_HERO_POST_TYPE, array(
		'labels'          => array(
			'name'               => 'Hero Banner',
			'singular_name'      => 'Banner Slide',
			'menu_name'          => 'Hero Banner',
			'all_items'          => 'Banner Slides',
			'add_new'            => 'Add Slide',
			'add_new_item'       => 'Add Banner Slide',
			'edit_item'          => 'Edit Banner Slide',
			'new_item'           => 'New Banner Slide',
			'search_items'       => 'Search Slides',
			'not_found'          => 'No slides yet.',
			'not_found_in_trash' => 'No slides in Trash.',
		),
		'public'          => false,
		'show_ui'         => true,
		'show_in_menu'    => true,
		'show_in_rest'    => false,
		'menu_position'   => 21,
		'menu_icon'       => 'dashicons-images-alt2',
		'supports'        => array( 'title', 'page-attributes' ),
		'capability_type' => 'post',
		'map_meta_cap'    => true,
	) );
} );

/** Turns what staff type into a safe link: "/path", "https://..." or "" (no link). */
function boss_hero_normalize_link( $raw ) {
	$raw = trim( (string) $raw );
	if ( '' === $raw ) {
		return '';
	}
	if ( preg_match( '#^https?://#i', $raw ) ) {
		return esc_url_raw( $raw, array( 'http', 'https' ) );
	}
	if ( 0 === stripos( $raw, 'www.' ) ) {
		return esc_url_raw( 'https://' . $raw, array( 'https' ) );
	}
	// Anything with another scheme (javascript:, data:, mailto: ...) is refused.
	if ( preg_match( '#^[a-z][a-z0-9+.-]*:#i', $raw ) ) {
		return '';
	}
	$path = '/' . ltrim( $raw, '/' );
	return preg_replace( '#[\s<>"\']#', '', $path );
}

/* ----------------------------- Slide fields ---------------------------- */

add_action( 'add_meta_boxes', function () {
	add_meta_box( 'boss_hero_slide_fields', 'Banner', 'boss_hero_render_fields', BOSS_HERO_POST_TYPE, 'normal', 'high' );
} );

function boss_hero_image_picker( $field, $label, $help, $attachment_id ) {
	$url = $attachment_id ? wp_get_attachment_image_url( $attachment_id, 'large' ) : '';
	?>
	<div class="boss-hero-picker" style="margin-bottom:24px">
		<p><strong><?php echo esc_html( $label ); ?></strong><br><span class="description"><?php echo esc_html( $help ); ?></span></p>
		<input type="hidden" name="<?php echo esc_attr( $field ); ?>" value="<?php echo esc_attr( $attachment_id ? $attachment_id : '' ); ?>">
		<div class="boss-hero-preview" style="margin:8px 0;<?php echo $url ? '' : 'display:none;'; ?>">
			<img src="<?php echo esc_url( $url ); ?>" alt="" style="max-width:100%;max-height:260px;border:1px solid #dcdcde;display:block">
		</div>
		<button type="button" class="button boss-hero-choose">Choose image</button>
		<button type="button" class="button-link-delete boss-hero-remove" style="margin-left:8px;<?php echo $url ? '' : 'display:none;'; ?>">Remove</button>
	</div>
	<?php
}

function boss_hero_render_fields( $post ) {
	wp_nonce_field( 'boss_hero_save', 'boss_hero_nonce' );
	$desktop = (int) get_post_meta( $post->ID, '_boss_hero_desktop_image', true );
	$mobile  = (int) get_post_meta( $post->ID, '_boss_hero_mobile_image', true );
	$link    = (string) get_post_meta( $post->ID, '_boss_hero_link', true );
	$new_tab = (bool) get_post_meta( $post->ID, '_boss_hero_new_tab', true );
	$alt     = (string) get_post_meta( $post->ID, '_boss_hero_alt', true );

	boss_hero_image_picker( 'boss_hero_desktop_image', 'Desktop image (required)', 'Recommended 1920 × 800 px (wide). JPG or WebP, ideally under 500 KB. Put any text and buttons into the image itself.', $desktop );
	boss_hero_image_picker( 'boss_hero_mobile_image', 'Mobile image (optional)', 'Recommended 1080 × 1350 px (portrait). If empty, phones show the desktop image.', $mobile );
	?>
	<p>
		<label for="boss_hero_link"><strong>Link when clicked (optional)</strong></label><br>
		<input type="text" id="boss_hero_link" name="boss_hero_link" value="<?php echo esc_attr( $link ); ?>" class="large-text" placeholder="/collections/luxury  or  https://www.instagram.com/...">
		<span class="description">A page on the store (e.g. <code>/collections/men</code>, <code>/product/some-perfume</code>, <code>/brands</code>) or a full web address. Leave empty for a banner that is not clickable.</span>
	</p>
	<p>
		<label><input type="checkbox" name="boss_hero_new_tab" value="1" <?php checked( $new_tab ); ?>> Open the link in a new tab</label>
	</p>
	<p>
		<label for="boss_hero_alt"><strong>Description for screen readers and Google (optional)</strong></label><br>
		<input type="text" id="boss_hero_alt" name="boss_hero_alt" value="<?php echo esc_attr( $alt ); ?>" class="large-text" placeholder="e.g. White Friday sale: up to 50% off luxury perfumes">
		<span class="description">If empty, the slide title is used.</span>
	</p>
	<p class="description">Use <strong>Order</strong> (right-hand panel) to set the position: lower numbers show first. Switch the homepage between this banner and the split hero under <strong>Hero Banner → Display Settings</strong>.</p>
	<?php
}

add_action( 'save_post_' . BOSS_HERO_POST_TYPE, function ( $post_id ) {
	if ( ! isset( $_POST['boss_hero_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['boss_hero_nonce'] ) ), 'boss_hero_save' ) ) {
		return;
	}
	if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
		return;
	}
	if ( ! current_user_can( 'edit_post', $post_id ) ) {
		return;
	}

	foreach ( array( 'boss_hero_desktop_image' => '_boss_hero_desktop_image', 'boss_hero_mobile_image' => '_boss_hero_mobile_image' ) as $field => $key ) {
		$id = isset( $_POST[ $field ] ) ? absint( $_POST[ $field ] ) : 0;
		if ( $id && wp_attachment_is_image( $id ) ) {
			update_post_meta( $post_id, $key, $id );
		} else {
			delete_post_meta( $post_id, $key );
		}
	}

	$link = isset( $_POST['boss_hero_link'] ) ? boss_hero_normalize_link( wp_unslash( $_POST['boss_hero_link'] ) ) : '';
	update_post_meta( $post_id, '_boss_hero_link', $link );
	update_post_meta( $post_id, '_boss_hero_new_tab', ! empty( $_POST['boss_hero_new_tab'] ) ? 1 : 0 );
	update_post_meta( $post_id, '_boss_hero_alt', isset( $_POST['boss_hero_alt'] ) ? sanitize_text_field( wp_unslash( $_POST['boss_hero_alt'] ) ) : '' );
} );

/* Media library picker for the two image fields. */
add_action( 'admin_enqueue_scripts', function ( $hook ) {
	$screen = get_current_screen();
	if ( ! $screen || BOSS_HERO_POST_TYPE !== $screen->post_type || ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
		return;
	}
	wp_enqueue_media();
	wp_add_inline_script( 'media-editor', <<<'JS'
jQuery(function ($) {
	$('.boss-hero-picker').each(function () {
		var box = $(this), input = box.find('input[type=hidden]'), preview = box.find('.boss-hero-preview'),
			img = preview.find('img'), remove = box.find('.boss-hero-remove'), frame;
		box.find('.boss-hero-choose').on('click', function (e) {
			e.preventDefault();
			if (!frame) {
				frame = wp.media({ title: 'Choose banner image', library: { type: 'image' }, button: { text: 'Use this image' }, multiple: false });
				frame.on('select', function () {
					var a = frame.state().get('selection').first().toJSON();
					var src = (a.sizes && a.sizes.large) ? a.sizes.large.url : a.url;
					input.val(a.id); img.attr('src', src); preview.show(); remove.show();
				});
			}
			frame.open();
		});
		remove.on('click', function (e) {
			e.preventDefault();
			input.val(''); img.attr('src', ''); preview.hide(); remove.hide();
		});
	});
});
JS
	);
} );

/* Slide list: show a thumbnail, the link and the order so staff can scan it. */
add_filter( 'manage_' . BOSS_HERO_POST_TYPE . '_posts_columns', function ( $columns ) {
	return array(
		'cb'               => $columns['cb'],
		'boss_hero_image'  => 'Banner',
		'title'            => 'Title',
		'boss_hero_link'   => 'Link',
		'boss_hero_order'  => 'Order',
		'date'             => $columns['date'],
	);
} );

add_action( 'manage_' . BOSS_HERO_POST_TYPE . '_posts_custom_column', function ( $column, $post_id ) {
	if ( 'boss_hero_image' === $column ) {
		$id = (int) get_post_meta( $post_id, '_boss_hero_desktop_image', true );
		echo $id ? wp_get_attachment_image( $id, 'medium', false, array( 'style' => 'width:180px;height:auto;display:block' ) ) : '<em>No image: will not show</em>';
	} elseif ( 'boss_hero_link' === $column ) {
		$link = (string) get_post_meta( $post_id, '_boss_hero_link', true );
		echo $link ? '<code>' . esc_html( $link ) . '</code>' : '&mdash;';
	} elseif ( 'boss_hero_order' === $column ) {
		echo (int) get_post_field( 'menu_order', $post_id );
	}
}, 10, 2 );

add_filter( 'manage_edit-' . BOSS_HERO_POST_TYPE . '_sortable_columns', function ( $columns ) {
	$columns['boss_hero_order'] = 'menu_order';
	return $columns;
} );

add_action( 'pre_get_posts', function ( $query ) {
	if ( is_admin() && $query->is_main_query() && BOSS_HERO_POST_TYPE === $query->get( 'post_type' ) && ! $query->get( 'orderby' ) ) {
		$query->set( 'orderby', array( 'menu_order' => 'ASC', 'date' => 'DESC' ) );
	}
} );

/* --------------------------- Display settings -------------------------- */

function boss_hero_get_mode() {
	$mode = get_option( 'boss_hero_mode', 'split' );
	return in_array( $mode, array( 'split', 'banner', 'hidden' ), true ) ? $mode : 'split';
}

function boss_hero_get_interval() {
	$seconds = (int) get_option( 'boss_hero_interval', 6 );
	return max( 2, min( 30, $seconds ) );
}

// Editors (not only admins) may change these settings.
add_filter( 'option_page_capability_' . BOSS_HERO_OPTION_GROUP, function () {
	return 'edit_others_posts';
} );

add_action( 'admin_init', function () {
	register_setting( BOSS_HERO_OPTION_GROUP, 'boss_hero_mode', array(
		'type'              => 'string',
		'default'           => 'split',
		'sanitize_callback' => function ( $value ) {
			return in_array( $value, array( 'split', 'banner', 'hidden' ), true ) ? $value : 'split';
		},
	) );
	register_setting( BOSS_HERO_OPTION_GROUP, 'boss_hero_interval', array(
		'type'              => 'integer',
		'default'           => 6,
		'sanitize_callback' => function ( $value ) {
			return max( 2, min( 30, (int) $value ) );
		},
	) );
} );

add_action( 'admin_menu', function () {
	add_submenu_page(
		'edit.php?post_type=' . BOSS_HERO_POST_TYPE,
		'Hero Display Settings',
		'Display Settings',
		'edit_others_posts',
		'boss-hero-settings',
		'boss_hero_render_settings'
	);
} );

function boss_hero_render_settings() {
	if ( ! current_user_can( 'edit_others_posts' ) ) {
		return;
	}
	$mode     = boss_hero_get_mode();
	$interval = boss_hero_get_interval();
	$slides   = wp_count_posts( BOSS_HERO_POST_TYPE );
	$live     = isset( $slides->publish ) ? (int) $slides->publish : 0;
	?>
	<div class="wrap">
		<h1>Hero Display Settings</h1>
		<p>Choose what the top of the homepage shows. Changes appear on the website within about a minute.</p>
		<form method="post" action="options.php">
			<?php settings_fields( BOSS_HERO_OPTION_GROUP ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row">Homepage hero</th>
					<td>
						<fieldset>
							<label><input type="radio" name="boss_hero_mode" value="split" <?php checked( $mode, 'split' ); ?>>
								<strong>Split hero</strong>: heading and buttons on the left, image on the right. Edit it under <em>Pages → homepage</em>.</label><br><br>
							<label><input type="radio" name="boss_hero_mode" value="banner" <?php checked( $mode, 'banner' ); ?>>
								<strong>Full-width banner</strong>: the published <a href="<?php echo esc_url( admin_url( 'edit.php?post_type=' . BOSS_HERO_POST_TYPE ) ); ?>">Banner Slides</a>, edge to edge. Several slides rotate automatically.</label><br><br>
							<label><input type="radio" name="boss_hero_mode" value="hidden" <?php checked( $mode, 'hidden' ); ?>>
								<strong>No hero</strong>: the homepage starts with the next section.</label>
						</fieldset>
						<?php if ( 'banner' === $mode && 0 === $live ) : ?>
							<p style="color:#b32d2e"><strong>There are no published slides, so the website is showing the split hero instead.</strong></p>
						<?php endif; ?>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="boss_hero_interval">Seconds per slide</label></th>
					<td>
						<input type="number" id="boss_hero_interval" name="boss_hero_interval" min="2" max="30" value="<?php echo esc_attr( $interval ); ?>" class="small-text">
						<p class="description">Only used when there is more than one published slide.</p>
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}

/* ------------------------------ Public API ----------------------------- */

function boss_hero_image_payload( $attachment_id ) {
	if ( ! $attachment_id ) {
		return null;
	}
	$src = wp_get_attachment_image_src( $attachment_id, 'full' );
	if ( ! $src ) {
		return null;
	}
	return array(
		'url'    => $src[0],
		'width'  => (int) $src[1],
		'height' => (int) $src[2],
	);
}

add_action( 'rest_api_init', function () {
	register_rest_route( 'boss/v1', '/hero', array(
		'methods'             => 'GET',
		'permission_callback' => '__return_true', // Published homepage content only.
		'callback'            => function () {
			$posts = get_posts( array(
				'post_type'        => BOSS_HERO_POST_TYPE,
				'post_status'      => 'publish',
				'numberposts'      => BOSS_HERO_MAX_SLIDES,
				'orderby'          => array( 'menu_order' => 'ASC', 'date' => 'DESC' ),
				'suppress_filters' => false,
			) );

			$slides = array();
			foreach ( $posts as $post ) {
				$desktop = boss_hero_image_payload( (int) get_post_meta( $post->ID, '_boss_hero_desktop_image', true ) );
				if ( ! $desktop ) {
					continue;
				}
				$alt = (string) get_post_meta( $post->ID, '_boss_hero_alt', true );
				$slides[] = array(
					'id'      => $post->ID,
					'title'   => get_the_title( $post ),
					'alt'     => '' !== $alt ? $alt : get_the_title( $post ),
					'link'    => (string) get_post_meta( $post->ID, '_boss_hero_link', true ),
					'new_tab' => (bool) get_post_meta( $post->ID, '_boss_hero_new_tab', true ),
					'desktop' => $desktop,
					'mobile'  => boss_hero_image_payload( (int) get_post_meta( $post->ID, '_boss_hero_mobile_image', true ) ),
				);
			}

			$response = rest_ensure_response( array(
				'mode'             => boss_hero_get_mode(),
				'interval_seconds' => boss_hero_get_interval(),
				'slides'           => $slides,
			) );
			// The storefront caches this for a minute itself; a server cache (LiteSpeed caches
			// REST responses by default) would delay staff changes until it was purged.
			$response->header( 'Cache-Control', 'no-cache, max-age=0' );
			$response->header( 'X-LiteSpeed-Cache-Control', 'no-cache' );
			return $response;
		},
	) );
} );
