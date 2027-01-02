what: The commands `lint`, `types` and `test` in `package.json` look at the apps and the packages alone. What only Frame itself needs has commands of its own, whose names begin with `repository:`.
why: A project does not have the files that the other half looked at.
see: You call one of the three in a script of your own and want the folder `tools` looked at too.
