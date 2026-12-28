#!/bin/sh
# Name: Reload AIReader
# Author: AIReader
# For trying a build: copy the .kpkg to the top of the Kindle's storage, this
# file to documents, and open it from the library like a book. Not part of
# the package.
package=/mnt/us/aireader_0.1.0_kindlehf.kpkg
kpm=/var/local/kmc/bin/kpm

# Before anything is removed, so a missing file leaves the app as it was.
if [ ! -s "$package" ]; then
    echo "No package at $package"
    exit 1
fi
echo "Reloading AIReader..."
# KPM does not replace a package of the same version. Books, settings and
# lookups are kept: uninstalling leaves /mnt/us/aireader alone.
"$kpm" uninstall aireader || echo "Nothing to uninstall."
if "$kpm" install "file://$package"; then
    echo "Done. Open AIReader from the library."
else
    echo "Install failed. Run this again, or see the lines above."
    exit 1
fi
