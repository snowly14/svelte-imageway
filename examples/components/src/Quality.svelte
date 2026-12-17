<script lang="ts">
  import { Image, Picture } from 'svelte-imageway';
  import photo from './landscape.png?w=320&format=webp;jpg&placeholder=none&img';
  let quality = $state(50);
  let raw = $state(false);
</script>

<details data-testid="quality-controls">
  <summary>Quality and original image verification</summary>
  <button onclick={() => (quality = quality === 50 ? 95 : 50)}>Change image quality</button>
  <button onclick={() => (raw = !raw)}>Toggle original images</button>
  <Image
    src={photo}
    {quality}
    unoptimized={raw}
    alt="Quality Image sample"
    width={320}
    height={213}
    sizes="320px"
    data-testid="quality-image"
  />
  <Picture
    src={photo}
    {quality}
    unoptimized={raw}
    alt="Quality Picture sample"
    width={320}
    height={213}
    sizes="320px"
    data-testid="quality-picture"
  />
  <Image src={photo} quality={20} alt="Low quality" sizes="320px" data-testid="quality-low" />
  <Image src={photo} quality={95} alt="High quality" sizes="320px" data-testid="quality-high" />
</details>
