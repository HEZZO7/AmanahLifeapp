import { archiveSha256, archiveSize, chunkHashes, chunkSize } from "./archive.mjs";

const additionalArchives = new Map(Object.entries({
  "royal-green": {
    "archiveSha256": "b6e02e651ece82d9ba3006487945e78a04c0b82b030b9b5722dc55a7f28d0ec5",
    "archiveSize": 25115563,
    "chunkSize": 4194304,
    "chunkHashes": [
      "6343020daa215be1e20d09988cced2bc28f7529ae42ef1da306c7aafe58f2757",
      "93b969f74fdf2954f45a649680b4febc18b986ff7d73e25aed8e2013cb999788",
      "e6249d5d80d8a999d80286be665efdf97f18b3bda889c93213e057b42d3ac0c1",
      "2a6db09f5e68ffe4b8626cfaa6e83cde7e62d05055550e81ab90feba91db0123",
      "9d83157a8bd1012229723e3036f03e15cac9ef84c460f459f2163280b496b3cc",
      "9da4a351da4624aff67f242e5e0b844db1991cfacee74c41aa4c612c720f9d08"
    ],
    "filename": "AmanahLife-Royal-Green.zip"
  },
  "royal-navy": {
    "archiveSha256": "316975297e347b83e95bd8023af22671caa1fe979ff42b7a42e5d5b84e499500",
    "archiveSize": 25107911,
    "chunkSize": 4194304,
    "chunkHashes": [
      "0eede4b73317341b3d034cedf78a139f95fd6f02841a77643ab4be14ab26683a",
      "9d8e87504d9d8a0852ba8dc600448e048f103a87ff79c1a29489378d2a6228b9",
      "69693a789018d688e818098d4071bd127cd9ef828f60b08665e1d8aedd73df6e",
      "414025abf578b85329efece6d4c5a3747dba74c96ba1264ece75d7e42960faf8",
      "1078414e1269a15b1f803760c08bc819a263d71d756ecf747a4f7f88f31b47a5",
      "d42ba3d69d92c9df0ec3bee0827e224de6c6ed6ebfeba6bd6d0b25d33116f87e"
    ],
    "filename": "AmanahLife-Royal-Navy.zip"
  },
  "clean-white": {
    "archiveSha256": "e417b08b58f76c6a1a851409581c053bcf408b6845f3bb8b08b631ea09abe69b",
    "archiveSize": 25088871,
    "chunkSize": 4194304,
    "chunkHashes": [
      "bf83535a4d880f8d75878a778bcb57e5d3cd4c39c3008546117e69e334697c31",
      "c6c2518f4ae1733898996ff4dcf7038c0c260ecf26b31492680facd53c474be2",
      "0149468512dde48f4a0bf284674677122555fde2fec14f51b068d889cbb6243c",
      "f417a7354392267e42892aa1de3c371a7397121f23ad0ea8d7475aa4b14316e1",
      "53e5effaa91259114cbcd5d3c823f8acbb5db07cfb297e584589072b6ef8689e",
      "413cbf5fd1a6b1405bc69be2f314cb42d5eb640ebc41d8dacaa668d0541698fe"
    ],
    "filename": "AmanahLife-Clean-White.zip"
  },
  "complete-collection": {
    "archiveSha256": "9de811d143c14b26af9ad740d7570a341dd437ce8c0fd874bfd8c37806f1f4e9",
    "archiveSize": 100417965,
    "chunkSize": 4194304,
    "chunkHashes": [
      "978e11558f52690c24f5838050cb7b174943b4ed6d42728a16afd97fd50bf6b6",
      "eca5af9b32c3c969d857dbd29177267c73af119486d85975368fa8218f6f8aab",
      "0cb127da726ff39f3a76220befa9edbcb524c6b1c6e45df7e3641e5354be23e3",
      "576e8b80baa96a71e948b0a0ce579b024f9df6444dbf2c5798b23e167cb82f70",
      "78c46877e53d24757350eb6c68cfc13ab5235e771a919cc4fb4b12ce89c26bc3",
      "9e5fdf0282e87dd39404921de600b4667773da4c42f05a4bdb80a798d71aefc7",
      "858238029f4e7671c1a3d540ba220475102b233f11371baaddb0e3b9edefc136",
      "82c8ec347d1dbec4ca5d1fc1d5cd4ad9ea41cf327bad9ba9e853a4b71f2919dc",
      "2aa95dc89de86dd8b2790d4db259f2894b592e9b4402454636196e7711207829",
      "2b50d132d2f4d35c47bc13de02dad5f14732f6163e67129bd5f5d58d53b43e47",
      "b45ef5839581bfa83bdc6d2fdc9f31df6534f36fa08c62eb4964a248fe1582c0",
      "de13530f7f75ae1170e83ea55580d2c6401eeffb2696060c6a10736143898ae7",
      "b6acc45c8da89edaf292e6d34a78c323dea0320e7bd1be7ba14d75d6262aa1e6",
      "95319f4a5777064bc54061dd4ab600fb15517cdeb86936140d74a9897bf864a1",
      "18c6c59db2a96ab3490256a90eb7161da54515c4d7be39cf26e5d948fa5febe3",
      "a109c1f1091beb1f97e63ebf6e7b5dfefbaab73fe86b3f275d99b697116c5697",
      "1eb925e6517f9a549abd27b17a15941f20ac8ca3b9f3d0d2ea67332f5e715919",
      "7a05df3d39d7f00aa963b9679b19f53039dbae4fdacd0272c93baed890be6433",
      "af6e58dd69d0c38b88196fd7728d2a719f20aee4210ddc987635ddd842b66341",
      "908c00da75de2b2813496bea86d67783e7e8a4685fab5ace3c8c647a9b08c334",
      "c4eee909424a40cf8c1a0ddbea61685f1b8e53964b7ff16904335844e72964a3",
      "e3f8cd4befbf6ac3debaab5aafa343488991b202d23730ce120ffa2203959840",
      "5f863e51562d3dda9ba838c73588518b3d6fee59e090f7d5027b96fa3efcd67e",
      "90b5dbea3ab0ae1730156fefe7a8c4ba503dff0ef3ad6a6ac5e35ea832dedb07"
    ],
    "filename": "AmanahLife-Complete-Collection.zip"
  }
}));

export function plannerArchive(slug = "desert-gold") {
  return slug === "desert-gold"
    ? { archiveSha256, archiveSize, chunkSize, chunkHashes }
    : additionalArchives.get(slug);
}

export const plannerChunkKey = (archive, index) => `${archive.archiveSha256}/${index}`;
