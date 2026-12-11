# https://wiki.nixos.org/wiki/NixOS_VM_tests
{
  pkgs26_05,
  # Nextcloud major versions to test, e.g. [ "34" ] for a quick single-version run
  versions ? [
    "32"
    "33"
    "34"
  ],
  ...
}:

let
  inherit (pkgs26_05) lib;
  # Safe lookup on pkgs26_05 catching eval errors
  tryAttr2605 =
    name:
    if builtins.hasAttr name pkgs26_05 then
      (
        let
          t = builtins.tryEval (builtins.getAttr name pkgs26_05);
        in
        if t.success then t.value else null
      )
    else
      null;

  packages = lib.genAttrs versions (version: tryAttr2605 "nextcloud${version}");

  src = ../../.;

  # Frontend bundle, built from the git-tracked sources
  # Update npmDepsHash after changes of package-lock.json with:
  # nix run github:NixOS/nixpkgs/nixos-26.05#prefetch-npm-deps -- package-lock.json
  qownnotesFrontend = pkgs26_05.buildNpmPackage {
    pname = "qownnotes-frontend";
    version = "0.0.0";
    inherit src;
    npmDepsHash = "sha256-CNOt1Fgd6Hn9eWyednpEPXdFC4n7uAodYG6MNFjwI9U=";
    installPhase = ''
      runHook preInstall
      mkdir -p $out
      cp -r css js $out/
      runHook postInstall
    '';
  };

  # The app as it is released (the files of release-files.txt) with the built frontend
  releaseFiles = lib.filter (line: line != "" && !lib.hasPrefix "#" line) (
    lib.splitString "\n" (builtins.readFile ../../release-files.txt)
  );
  qownnotesApp = pkgs26_05.runCommand "qownnotes-app" { inherit src; } ''
    mkdir -p $out
    for file in ${lib.escapeShellArgs releaseFiles}; do
      if [ -e "$src/$file" ] && [ "$file" != css ] && [ "$file" != js ]; then
        cp -r "$src/$file" $out/
      fi
    done
    cp -r ${qownnotesFrontend}/{css,js} $out/
  '';

  mkNode = version: pkg: {
    "nextcloud${version}" = _: {
      virtualisation.memorySize = 1536;
      services.nextcloud = {
        enable = true;
        package = pkg;
        hostName = "localhost";
        config = {
          adminuser = "admin";
          adminpassFile = "/etc/nextcloud-adminpass";
          dbtype = "sqlite";
          dbname = "nextcloud";
        };
        extraApps = {
          qownnotes = qownnotesApp;
        };
        extraAppsEnable = true;
      };
      environment = {
        etc = {
          "nextcloud-adminpass".text = "adminpass";
          "qownnotes-tag-concurrency.py".source = ./tag_concurrency.py;
          "qownnotes-desktop-fixture.sqlite".source = ../fixtures/notes-sqlite/desktop-16-seeded.sqlite;
          "qownnotes-desktop-15-fixture.sqlite".source = ../fixtures/notes-sqlite/desktop-15-seeded.sqlite;
          "qownnotes-android-fixture.sqlite".source = ../fixtures/notes-sqlite/android-16.sqlite;
        };
        # For verifying notes.sqlite files written by the app
        systemPackages = [
          pkgs26_05.sqlite
          pkgs26_05.python3
        ];
      };
    };
  };

  nodes = lib.foldl' (acc: version: acc // mkNode version packages.${version}) { } versions;

  testCalls = lib.concatMapStringsSep "\n" (
    version: ''test_version(nextcloud${version}, "${version}", "${packages.${version}.version}")''
  ) versions;
in
# Fail early if any required Nextcloud package is missing
assert lib.all (
  version: lib.assertMsg (packages.${version} != null) "Missing required package: nextcloud${version}"
) versions;

pkgs26_05.testers.nixosTest {
  name = "nextcloud_qownnotes";
  inherit nodes;
  interactive.sshBackdoor.enable = true; # provides ssh-config & vsock access (needs host vsock support)
  testScript = builtins.readFile ./test_qownnotes.py + ''
    APP_VERSION = ET.fromstring(${builtins.toJSON (builtins.readFile ../../appinfo/info.xml)}).findtext("version")
    CLIENT_REQUESTS = json.loads(${builtins.toJSON (builtins.readFile ../fixtures/client-contracts/requests.json)})

    ${testCalls}
    print("ALL_TESTS_DONE")
  '';
}
