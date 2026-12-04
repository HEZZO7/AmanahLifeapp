import { createHash } from "node:crypto";

export const archiveStore = "amanahlife-desert-gold-sandbox-archive";
export const archiveSha256 = "532d64970a5f7c4fc5d0af9304426084f7fe48f2f861642b604be811352c14ee";
export const archiveSize = 25104688;
export const chunkSize = 4 * 1024 * 1024;
export const chunkHashes = [
  "c2b1a3017c64573fb5bc51ecfba859467f2c9e5fc5ec0b5b9dad4b7bd9852934",
  "650a8abf28ecfa3277f01806a2150230a52cac44c96aa15a73c5575b59df15bb",
  "5733f7981ac82c6db32ff6d5fd096b792ebe3a36493a59c274fa51b95bf6bf52",
  "553c6eddcaf24c264dc1bf43dcac411caf8d2b86ecda8b11f538207ea8f75bd7",
  "2dd5f849c68c67143296ef7705eb3a9031b3cc1325403f8088229d1826a6f429",
  "0ff1f284bb19514ce8337f6ffa26c3b6dee2c595406db391cddd9c0cf5c44cb2",
];
export const chunkKey = (index) => `${archiveSha256}/${index}`;
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
