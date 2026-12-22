"""Drive the production audio gate with a reproducible permutation in tests."""
def fixed_pairs(page):
    page.add_init_script("""const random=crypto.getRandomValues.bind(crypto)
      crypto.getRandomValues=a=>a instanceof Uint32Array?a.fill(0):random(a)""")

def validate(page):
    page.click('#confirmSound')
    page.wait_for_selector('#blindSheet[open]')
    for i,choice in enumerate([0,2,0,1,2,1]):
        for j in range(2):
            page.locator('#audition button').nth(j).click()
            page.wait_for_function("j=>document.querySelectorAll('#audition button')[j].textContent.startsWith('✓')",arg=j)
        page.locator('#vote button').nth(choice).click()
    page.wait_for_selector('#blindSheet',state='hidden')
